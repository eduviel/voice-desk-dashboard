const RETRY_MS = 3000;

/** Follows one live value from the server, reconnecting for as long as the page is open. */
export function subscribe<T>(topic: string, listener: (value: T) => void): () => void {
  let source: EventSource;
  let retry: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    source = new EventSource("/api/stream");
    source.addEventListener(topic, (event) => listener(JSON.parse((event as MessageEvent<string>).data)));
    source.onerror = () => {
      // The browser retries dropped connections itself, but gives up on error responses.
      if (source.readyState === EventSource.CLOSED) retry = setTimeout(connect, RETRY_MS);
    };
  };
  connect();

  return () => {
    clearTimeout(retry);
    source.close();
  };
}
