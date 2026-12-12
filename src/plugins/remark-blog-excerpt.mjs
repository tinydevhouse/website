function plainText(node) {
  if (node.type === 'text' || node.type === 'inlineCode') return node.value;
  if (node.type === 'break') return ' ';
  return node.children?.map(plainText).join('') ?? '';
}

export default function remarkBlogExcerpt() {
  return (tree, file) => {
    const frontmatter = ((file.data.astro ??= {}).frontmatter ??= {});
    frontmatter.blogExcerpt = tree.children
      .filter((node) => node.type === 'paragraph')
      .map((node) => plainText(node).replace(/\s+/g, ' ').trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' ');
  };
}
