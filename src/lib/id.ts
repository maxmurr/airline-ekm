const ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

const prefixes = {
  embedding: "emb",
  chat: "chat",
  message: "msg",
  part: "part",
  feedback: "fbk",
  evalRule: "erl",
  evalDataset: "eds",
  evalRun: "ern",
  evalResult: "ers",
  semanticCache: "sch",
  user: "usr",
  account: "acc",
  session: "ses",
  verification: "ver",
};

type GenerateIdOptions = {
  length?: number;
  separator?: string;
};

export function generateId(
  prefix?: keyof typeof prefixes,
  { length = 12, separator = "_" }: GenerateIdOptions = {}
) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  const id = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join("");
  return prefix ? `${prefixes[prefix]}${separator}${id}` : id;
}
