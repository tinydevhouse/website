const ui = {
  backLink: '← Blog',
  readingTime: (n: number) => `${n} min read`,
  updated: 'Updated',
  relatedPosts: 'Related',
  allPosts: 'All posts →',
  blogEyebrow: 'Building & writing',
  blogTitle: 'Blog',
  notesTitle: 'Notes',
  notesDescription:
    'Short notes from the workbench: what we built today, small wins, and things that broke.',
  heroTitle: 'Tiny Dev House',
  heroTitleLine2: '',
  viewAll: 'All posts →',
  readLink: 'Read →',
  postFeed: {
    all: 'All',
    filterLabel: 'Filter posts by category',
    previousCategories: 'Scroll categories left',
    nextCategories: 'Scroll categories right',
    searchLabel: 'Search posts',
    empty: 'No posts match this filter.',
    more: 'Load more',
    read: 'Read',
  },
};

export function getUiText() {
  return ui;
}
