import { ProxyAgent } from "undici";

const proxy = process.env.OPENAI_PROXY_URL?.trim();
let dispatcher: ProxyAgent | undefined;

if (proxy) {
  try {
    dispatcher = new ProxyAgent(proxy);
  } catch (error) {
    console.info(
      "[studio-server/openaiFetch] Ignoring invalid OPENAI_PROXY_URL and using direct fetch:",
      error instanceof Error ? error.message : String(error),
    );
    dispatcher = undefined;
  }
}

export const openaiFetch: typeof fetch = async (input, init) => {
  if (!dispatcher) {
    return fetch(input, init);
  }

  try {
    const options = { ...init, dispatcher };
    return await fetch(input, options);
  } catch (error) {
    if (init?.signal?.aborted) {
      throw error;
    }
    dispatcher = undefined;
    console.info(
      "[studio-server/openaiFetch] Configured proxy unreachable; retrying with direct fetch.",
    );
    return fetch(input, init);
  }
};
