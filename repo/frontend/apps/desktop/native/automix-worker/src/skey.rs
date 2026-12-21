use anyhow::{ensure, Context, Result};
use ort::{session::Session, value::Tensor};
use serde::Serialize;

pub const SAMPLE_RATE: usize = 22_050;
pub const MAX_SECONDS: usize = 240;

/// Camelot wheel labels indexed by `key` (`0..11` = C..B major, `12..23` = C..B minor)
const CAMELOT_WHEEL: [&str; 24] = [
    // Major (C..B)
    "8B", "3B", "10B", "5B", "12B", "7B", "2B", "9B", "4B", "11B", "6B", "1B",
    // Minor (C..B)
    "5A", "12A", "7A", "2A", "9A", "4A", "11A", "6A", "1A", "8A", "3A", "10A",
];

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SKeyResult {
    /// `0..11` = C..B major, `12..23` = C..B minor
    pub key: u8,
    pub confidence: f64,
    pub camelot: &'static str,
}

/// Deezer S-KEY 输出标签映射（与 HyPlayer `SKeyAnalyzer.ToKey` 完全一致）
#[inline]
pub(crate) fn to_key(label: usize) -> u8 {
    if label < 12 {
        ((9 + label) % 12) as u8
    } else {
        (12 + (11 + label - 12) % 12) as u8
    }
}

#[inline]
pub(crate) fn camelot_for_key(key: u8) -> &'static str {
    CAMELOT_WHEEL[(key as usize) % 24]
}

/// 对 `scores` `[24]` 做排序、有限性校验及置信度（top1 - top2）计算
pub(crate) fn postprocess_scores(scores: &[f32]) -> Result<SKeyResult> {
    ensure!(scores.len() == 24, "skey 输出维度必须为 24，实际 {}", scores.len());
    let mut order: Vec<usize> = (0..24).collect();
    order.sort_by(|&a, &b| scores[b].total_cmp(&scores[a]));
    let best = order[0];
    let second = order[1];
    ensure!(scores[best].is_finite(), "skey 最高分不是有限数值");
    let margin = if scores[second].is_finite() {
        (scores[best] - scores[second]).max(0.0) as f64
    } else {
        0.0
    };
    let confidence = (margin * 1000.0).round() / 1000.0;
    let key = to_key(best);
    Ok(SKeyResult {
        key,
        confidence,
        camelot: camelot_for_key(key),
    })
}

pub fn run(session: &mut Session, mono: &[f32]) -> Result<SKeyResult> {
    ensure!(
        mono.len() >= SAMPLE_RATE * 3,
        "skey 需要至少 3 秒的 22050 Hz 单声道 PCM"
    );
    let length = mono.len().min(SAMPLE_RATE * MAX_SECONDS);
    let start = (mono.len() - length) / 2;
    let slice = mono[start..start + length].to_vec();

    let input = Tensor::from_array(([1, length], slice))?;
    let results = session.run(ort::inputs!["audio" => input])?;
    let (_, scores) = results
        .get("scores")
        .context("skey 模型缺少输出张量 scores")?
        .try_extract_tensor::<f32>()?;
    postprocess_scores(scores)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn to_key_matches_hyplayer_deezer_mapping() {
        // Major labels 0..11 map to (9 + label) % 12
        assert_eq!(to_key(0), 9); // A major
        assert_eq!(to_key(3), 0); // C major
        assert_eq!(to_key(11), 8); // G# major
        // Minor labels 12..23 map to 12 + (11 + label - 12) % 12
        assert_eq!(to_key(12), 23); // B minor
        assert_eq!(to_key(13), 12); // C minor
        assert_eq!(to_key(22), 21); // A minor

        // Bijection onto 0..24
        let mapped: HashSet<u8> = (0..24).map(to_key).collect();
        assert_eq!(mapped.len(), 24);
    }

    #[test]
    fn camelot_wheel_is_bijective_and_pairs_relative_keys() {
        let unique: HashSet<&str> = (0..24).map(camelot_for_key).collect();
        assert_eq!(unique.len(), 24);

        // C major (0) <-> A minor (21)
        assert_eq!(camelot_for_key(0), "8B");
        assert_eq!(camelot_for_key(21), "8A");
        // G major (7) <-> E minor (16)
        assert_eq!(camelot_for_key(7), "9B");
        assert_eq!(camelot_for_key(16), "9A");
        // A major (9) <-> F# minor (18)
        assert_eq!(camelot_for_key(9), "11B");
        assert_eq!(camelot_for_key(18), "11A");
        // Verify every major root matches its relative minor (-3 semitones)
        for maj in 0..12_u8 {
            let rel_min = 12 + (maj + 9) % 12;
            let b = camelot_for_key(maj);
            let a = camelot_for_key(rel_min);
            assert_eq!(&b[..b.len() - 1], &a[..a.len() - 1]);
            assert!(b.ends_with('B'));
            assert!(a.ends_with('A'));
        }
    }

    #[test]
    fn postprocess_scores_selects_best_and_rounds_margin() {
        let mut scores = vec![0.0_f32; 24];
        scores[3] = 0.8764; // label 3 -> key 0 (C major, 8B)
        scores[22] = 0.5121; // second best
        let res = postprocess_scores(&scores).unwrap();
        assert_eq!(res.key, 0);
        assert_eq!(res.camelot, "8B");
        assert!((res.confidence - 0.364).abs() < 1e-6);

        assert!(postprocess_scores(&[0.0; 12]).is_err());
        let mut bad = vec![0.0_f32; 24];
        bad[0] = f32::NAN;
        // total_cmp places NaN at the top so the finite guard triggers
        assert!(postprocess_scores(&bad).is_err());
    }
}
