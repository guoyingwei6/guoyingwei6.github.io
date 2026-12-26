export const siteConfig = {
  urls: {
    cloudflarePages: 'https://academic.guoyingwei.top',
    githubPages: 'https://guoyingwei6.github.io',
  },
  profile: {
    name: 'Yingwei Guo',
    headline: 'Postdoctoral Researcher',
    affiliation: 'Institute of Animal Science, Chinese Academy of Agricultural Sciences (IAS-CAAS)',
    location: 'Beijing, China',
    showAvatar: true,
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
  },
  seo: {
    defaultDescription: 'Yingwei Guo, Postdoctoral Researcher in livestock population genomics.',
    homeDescription: 'Yingwei Guo, Postdoctoral Researcher in livestock population genomics at IAS-CAAS, Beijing.',
    publicationsDescription: 'Peer-reviewed publications by Yingwei Guo in livestock population genomics and animal genetics.',
    notesDescription: 'Notes on bioinformatics, research workflows, and technical tooling.',
  },
  footerLinks: [
    { label: 'Jottings', href: 'https://moireblog.guoyingwei.top', external: true },
    { label: 'Photos', href: 'https://photos.guoyingwei.top', external: true },
  ],
  publications: {
    authorAliases: ['Yingwei Guo', 'Guo, Yingwei'],
    recentLimit: 5,
    sync: {
      orcid: '0000-0003-4236-0111',
      openAlexAuthorId: 'A5038391614',
      mailto: 'guoyingwei@caas.cn',
      preprintPrefixes: ['10.1101/', '10.21203/', '10.20944/'],
    },
    researchMap: {
      enabled: true,
      layout: 'auto',
      timeline: 'beside',
      filterLabel: 'Species:',
      model: 'openai/gpt-4.1-mini',
    },
  },
};

export default siteConfig;
