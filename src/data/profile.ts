export interface ProfileLink {
  label: string;
  href: string;
  external?: boolean;
}

export interface Profile {
  name: string;
  headline: string;
  affiliation: string;
  location: string;
  bio: string;
  links: ProfileLink[];
  googleScholarUrl?: string;
  experience: string[];
}

export const profile: Profile = {
  name: 'Yingwei Guo',
  headline: 'Postdoctoral Researcher',
  affiliation: 'Institute of Animal Science, Chinese Academy of Agricultural Sciences (IAS-CAAS)',
  location: 'Beijing, China',
  bio: 'My research focuses on livestock population genomics, with an emphasis on haplotype phasing, genotype imputation, breed identification, and genomic breed composition (GBC). I also investigate landscape and adaptive genomics to understand genetic diversity and environmental adaptation across domestic animal populations.',
  links: [
    { label: 'Email', href: 'mailto:guoyingwei@caas.cn' },
    { label: 'ORCID', href: 'https://orcid.org/0000-0003-4236-0111', external: true },
    { label: 'GitHub', href: 'https://github.com/guoyingwei6', external: true },
  ],
  googleScholarUrl: 'https://scholar.google.com/citations?user=bEdvoI0AAAAJ&hl=en',
  experience: [
    'Postdoctoral Researcher, Institute of Animal Science, Chinese Academy of Agricultural Sciences (CAAS), Beijing',
    'Ph.D. in Animal Genetics, Breeding and Reproduction, Northwest A&F University, Yangling',
  ],
};
