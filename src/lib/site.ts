import { siteConfig } from '../../site.config.mjs';

export interface ProfileLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface FooterLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface Profile {
  name: string;
  headline: string;
  affiliation: string;
  location: string;
  showAvatar?: boolean;
  bio: string;
  links: ProfileLink[];
  googleScholarUrl?: string;
  experience: string[];
}

export interface SiteSeo {
  defaultDescription: string;
  homeDescription: string;
  publicationsDescription: string;
  notesDescription: string;
}

export interface PublicationsSyncConfig {
  orcid: string;
  openAlexAuthorId: string;
  mailto: string;
  preprintPrefixes: string[];
}

export interface ResearchMapConfig {
  enabled?: boolean;
  layout?: 'auto' | 'overlap' | 'network' | 'bubbles';
  timeline?: 'beside' | 'switch';
  filterLabel?: string;
  model?: string;
}

export interface PublicationsConfig {
  authorAliases: string[];
  recentLimit: number;
  sync: PublicationsSyncConfig;
  researchMap?: ResearchMapConfig;
}

export interface SiteUrls {
  cloudflarePages: string;
  githubPages: string;
}

export interface SiteConfig {
  urls: SiteUrls;
  profile: Profile;
  seo: SiteSeo;
  footerLinks: FooterLink[];
  publications: PublicationsConfig;
}

export const site: SiteConfig = siteConfig;
export const profile: Profile = site.profile;
