import { aviationDomainConfig } from "./aviation";
import { legalDomainConfig } from "./legal";

export type DomainId = "aviation" | "legal";

export type DomainConfig = {
  id: DomainId;
  name: string;
  systemPrompt: string;
  searchToolDescription: string;
};

const domainRegistry: Record<DomainId, DomainConfig> = {
  aviation: aviationDomainConfig,
  legal: legalDomainConfig,
};

export function getDomainConfig(domainId: DomainId): DomainConfig {
  const config = domainRegistry[domainId];
  if (!config) {
    throw new Error(`Unknown domain: ${domainId}`);
  }
  return config;
}

export { aviationDomainConfig, legalDomainConfig };
