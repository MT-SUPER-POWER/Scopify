export interface TrackIndexCellProps {
  index: number;
  isActive: boolean;
  isPlaying: boolean;
  onPlay: () => void;
  setIsPlaying: (isPlaying: boolean) => void;
}
