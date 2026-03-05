export type StreamCaptureResult<T> = {
  stream: TransformStream<T, T>;
  getChunks: () => T[];
};

export function createCapturingTransformStream<T>(): StreamCaptureResult<T> {
  const chunks: T[] = [];

  const stream = new TransformStream<T, T>({
    transform(chunk, controller) {
      chunks.push(structuredClone(chunk));
      controller.enqueue(chunk);
    },
  });

  return {
    stream,
    getChunks: () => chunks,
  };
}

export function createCapturingTransformStreamWithCallback<T>(
  onComplete: (chunks: T[]) => void | Promise<void>
): TransformStream<T, T> {
  const chunks: T[] = [];

  return new TransformStream<T, T>({
    transform(chunk, controller) {
      chunks.push(structuredClone(chunk));
      controller.enqueue(chunk);
    },
    async flush() {
      await onComplete(chunks);
    },
  });
}
