use anyhow::{ensure, Context, Result};
use ort::{ep, logging::LogLevel, session::Session};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    fs,
    io::{self, Read},
    path::{Path, PathBuf},
    time::Instant,
};

mod beat_this;
mod mdx_vocal;
mod skey;

const MAX_REQUEST_BYTES: usize = 256_000;

#[derive(Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "snake_case")]
enum Kind {
    BeatThis,
    Skey,
    MdxVocal,
}

impl Kind {
    fn as_str(self) -> &'static str {
        match self {
            Kind::BeatThis => "beat_this",
            Kind::Skey => "skey",
            Kind::MdxVocal => "mdx_vocal",
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Request {
    kind: Kind,
    model_path: PathBuf,
    #[serde(default)]
    aux_path: Option<PathBuf>,
    input_path: PathBuf,
    #[serde(default)]
    ort_lib_path: Option<PathBuf>,
    #[serde(default)]
    cpu_only: bool,
    #[serde(default)]
    offset_seconds: f64,
}

/// 读取小端 FP32 原始 PCM 文件，拒绝长度不齐或包含非有限值的输入
pub(crate) fn read_f32_le_samples(path: &Path) -> Result<Vec<f32>> {
    let bytes = fs::read(path).with_context(|| format!("读取输入文件失败: {}", path.display()))?;
    ensure!(bytes.len().is_multiple_of(4), "输入 FP32 文件字节长度不完整");
    let samples: Vec<f32> = bytes
        .as_chunks::<4>()
        .0
        .iter()
        .map(|chunk| f32::from_le_bytes(*chunk))
        .collect();
    ensure!(
        samples.iter().all(|value| value.is_finite()),
        "输入包含非有限浮点值"
    );
    Ok(samples)
}

/// 按优先级解析 ONNX Runtime 动态库路径：`ortLibPath` -> `ORT_DYLIB_PATH` -> 可执行文件同目录
fn resolve_ort_lib_path(request_path: Option<&Path>) -> Result<PathBuf> {
    if let Some(path) = request_path {
        if !path.as_os_str().is_empty() {
            return Ok(path.to_path_buf());
        }
    }
    if let Some(env_path) = std::env::var_os("ORT_DYLIB_PATH") {
        if !env_path.is_empty() {
            return Ok(PathBuf::from(env_path));
        }
    }
    let executable = std::env::current_exe().context("无法获取当前可执行文件路径")?;
    let directory = executable.parent().context("分析进程路径无效")?;
    let library = if cfg!(windows) {
        "onnxruntime.dll"
    } else if cfg!(target_os = "macos") {
        "libonnxruntime.dylib"
    } else {
        "libonnxruntime.so"
    };
    Ok(directory.join(library))
}

/// 将当前分析子进程降为低优先级，避免抢占实时音频播放线程
fn set_low_priority() {
    #[cfg(unix)]
    unsafe {
        let _ = libc::setpriority(libc::PRIO_PROCESS, 0, 10);
    }
    #[cfg(windows)]
    unsafe {
        use windows::Win32::System::Threading::{
            GetCurrentProcess, SetPriorityClass, BELOW_NORMAL_PRIORITY_CLASS,
        };
        let _ = SetPriorityClass(GetCurrentProcess(), BELOW_NORMAL_PRIORITY_CLASS);
    }
}

/// 获取当前分析进程的峰值物理内存（字节）
fn peak_memory() -> u64 {
    #[cfg(windows)]
    unsafe {
        use windows::Win32::System::{
            ProcessStatus::{GetProcessMemoryInfo, PROCESS_MEMORY_COUNTERS},
            Threading::GetCurrentProcess,
        };
        let mut counters = PROCESS_MEMORY_COUNTERS::default();
        let size = std::mem::size_of_val(&counters) as u32;
        if GetProcessMemoryInfo(GetCurrentProcess(), &mut counters, size).is_ok() {
            return counters.PeakWorkingSetSize as u64;
        }
        0
    }
    #[cfg(unix)]
    unsafe {
        let mut usage: libc::rusage = std::mem::zeroed();
        if libc::getrusage(libc::RUSAGE_SELF, &mut usage) != 0 {
            return 0;
        }
        let bytes = usage.ru_maxrss as u64;
        if cfg!(target_os = "macos") {
            bytes
        } else {
            bytes * 1024
        }
    }
}

/// 创建 ONNX 推理会话：Windows 默认尝试 DirectML 并自动回退 CPU，macOS/Linux 使用 CPU
fn create_session(model_path: &Path, cpu_only: bool) -> Result<(Session, &'static str)> {
    let mut use_gpu = cfg!(windows) && !cpu_only;
    loop {
        let candidate = (|| -> Result<Session> {
            let mut builder = Session::builder()?
                .with_intra_threads(4)?
                .with_inter_threads(1)?
                .with_parallel_execution(false)?
                .with_memory_pattern(false)?
                .with_config_entry("session.intra_op.allow_spinning", "0")?
                .with_config_entry("session.inter_op.allow_spinning", "0")?
                .with_log_level(LogLevel::Error)?;
            let mut providers = Vec::new();
            #[cfg(windows)]
            if use_gpu {
                providers.push(
                    ep::DirectML::default()
                        .with_device_id(0)
                        .build()
                        .error_on_failure(),
                );
            }
            providers.push(ep::CPU::default().with_arena_allocator(false).build());
            builder = builder.with_execution_providers(providers)?;
            Ok(builder.commit_from_file(model_path)?)
        })();
        match candidate {
            Ok(session) => return Ok((session, if use_gpu { "DirectML" } else { "CPU" })),
            Err(error) if !use_gpu => return Err(error),
            Err(_) => use_gpu = false,
        }
    }
}

/// 执行单次推理任务并返回紧凑 JSON 响应
fn run() -> Result<Value> {
    let began = Instant::now();
    set_low_priority();

    let mut input = String::new();
    io::stdin()
        .take((MAX_REQUEST_BYTES + 1) as u64)
        .read_to_string(&mut input)?;
    ensure!(input.len() <= MAX_REQUEST_BYTES, "分析请求过大");
    let request: Request = serde_json::from_str(&input).context("解析分析请求 JSON 失败")?;
    ensure!(
        request.offset_seconds.is_finite() && request.offset_seconds >= 0.0,
        "offsetSeconds 必须为非负有限数"
    );

    let ort_lib_path = resolve_ort_lib_path(request.ort_lib_path.as_deref())?;
    ensure!(
        ort_lib_path.is_file(),
        "找不到 ONNX Runtime 动态库: {}",
        ort_lib_path.display()
    );
    ort::init_from(&ort_lib_path)
        .with_context(|| format!("加载 ONNX Runtime 动态库失败: {}", ort_lib_path.display()))?
        .with_name("AutoMix")
        .with_telemetry(false)
        .commit();

    let (mut session, backend) = create_session(&request.model_path, request.cpu_only)?;
    let samples = read_f32_le_samples(&request.input_path)?;

    let result = match request.kind {
        Kind::BeatThis => {
            let aux_path = request
                .aux_path
                .as_deref()
                .context("beat_this 需要 auxPath 指向 mel-filterbank.bin")?;
            let output = beat_this::run(&mut session, &samples, aux_path)?;
            serde_json::to_value(output)?
        }
        Kind::Skey => {
            let output = skey::run(&mut session, &samples)?;
            serde_json::to_value(output)?
        }
        Kind::MdxVocal => {
            let output = mdx_vocal::run(&mut session, &samples, request.offset_seconds)?;
            serde_json::to_value(output)?
        }
    };

    Ok(json!({
        "kind": request.kind.as_str(),
        "result": result,
        "backend": backend,
        "memoryMb": (peak_memory() as f64 / 1_048_576.0).round(),
        "seconds": (began.elapsed().as_secs_f64() * 1000.0).round() / 1000.0,
    }))
}

/// 只向 stdout 输出单行紧凑协议 JSON，错误写入 stderr 后立即退出以释放全部内存
fn main() {
    match run() {
        Ok(result) => println!("{result}"),
        Err(error) => {
            eprintln!("{error:#}");
            std::process::exit(1);
        }
    }
}
