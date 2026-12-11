/** 输出拥有混音轨道，不拥有传入的麦克风；dispose 必须幂等。 */
export interface AudioCapture {
  stream: MediaStream;
  dispose(): void;
}
