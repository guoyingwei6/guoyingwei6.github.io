const SKIP_MDAST_TYPES = new Set([
  "code",
  "inlineCode",
  "math",
  "inlineMath",
  "yaml",
  "toml",
  "html",
]);

const CALLOUT_TYPES = new Set([
  "note",
  "summary",
  "tip",
  "important",
  "warning",
  "caution",
]);

const CALLOUT_HEAD_RE = /^\[!([a-zA-Z]+)\]([+-])?(?=[ \t\n]|$)[ \t]*/;
const WIKILINK_RE = /(?<!\!)\[\[([^\[\]\n]+)\]\]/g;

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function formatWikilink(rawInner) {
  const pipeIndex = rawInner.indexOf("|");
  if (pipeIndex !== -1) {
    const alias = rawInner.slice(pipeIndex + 1).trim();
    if (alias) return alias;
  }
  const targetPart = (pipeIndex !== -1 ? rawInner.slice(0, pipeIndex) : rawInner).trim();
  const hashIndex = targetPart.indexOf("#");
  if (hashIndex !== -1) {
    const target = targetPart.slice(0, hashIndex).trim();
    const heading = targetPart.slice(hashIndex + 1).trim().replace(/^#+/, "").trim();
    if (target && heading) return `${target} / ${heading}`;
    return heading || target;
  }
  return targetPart;
}

function splitFirstLine(children) {
  const titleChildren = [];
  const restChildren = [];
  let seenNewline = false;

  for (const child of children) {
    if (seenNewline) {
      restChildren.push(child);
      continue;
    }
    if (child.type === "break") {
      seenNewline = true;
      continue;
    }
    if (child.type === "text" && typeof child.value === "string") {
      const nl = child.value.indexOf("\n");
      if (nl !== -1) {
        const before = child.value.slice(0, nl);
        const after = child.value.slice(nl + 1);
        if (before) titleChildren.push({ ...child, value: before });
        if (after) restChildren.push({ ...child, value: after });
        seenNewline = true;
        continue;
      }
    }
    titleChildren.push(child);
  }

  return { titleChildren, restChildren };
}

function transformCallout(node) {
  if (!Array.isArray(node.children) || node.children.length === 0) return;
  const firstBlock = node.children[0];
  if (firstBlock.type !== "paragraph" || !Array.isArray(firstBlock.children) || firstBlock.children.length === 0) {
    return;
  }
  const firstInline = firstBlock.children[0];
  if (firstInline.type !== "text" || typeof firstInline.value !== "string") return;

  const match = firstInline.value.match(CALLOUT_HEAD_RE);
  if (!match) return;

  const type = match[1].toLowerCase();
  if (!CALLOUT_TYPES.has(type)) return;

  const fold = match[2] || "";
  const afterMarker = firstInline.value.slice(match[0].length);

  const inlineCopies = firstBlock.children.slice(1);
  const firstInlineList = afterMarker
    ? [{ ...firstInline, value: afterMarker }, ...inlineCopies]
    : inlineCopies;

  const { titleChildren, restChildren } = splitFirstLine(firstInlineList);
  const hasCustomTitle = titleChildren.some((c) => {
    if (c.type === "text") return c.value.trim().length > 0;
    return true;
  });

  const finalTitleChildren = hasCustomTitle
    ? titleChildren
    : [{ type: "text", value: capitalize(type) }];

  const bodyBlocks = node.children.slice(1);
  if (restChildren.length > 0) {
    bodyBlocks.unshift({
      type: "paragraph",
      children: restChildren,
    });
  }

  const isFoldable = fold === "+" || fold === "-";
  const titleNode = {
    type: "paragraph",
    data: {
      hName: isFoldable ? "summary" : "p",
      hProperties: {
        className: ["callout-title"],
      },
    },
    children: finalTitleChildren,
  };

  node.data = {
    ...(node.data || {}),
    hName: isFoldable ? "details" : "div",
    hProperties: {
      className: ["callout", `callout-${type}`],
      "data-callout": type,
      ...(fold === "+" ? { open: true } : {}),
    },
  };
  node.children = [titleNode, ...bodyBlocks];
}

function walkMdast(node) {
  if (!node || typeof node !== "object") return;
  if (SKIP_MDAST_TYPES.has(node.type)) return;

  if (node.type === "blockquote") {
    transformCallout(node);
  }

  if (node.type === "text" && typeof node.value === "string" && node.value.includes("[[")) {
    node.value = node.value.replace(WIKILINK_RE, (_m, inner) => formatWikilink(inner));
  }

  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walkMdast(child);
    }
  }
}

export function remarkObsidianCompat() {
  return (tree) => {
    walkMdast(tree);
  };
}

function walkHast(node) {
  if (!node || typeof node !== "object") return;
  if (node.type === "element") {
    if (node.tagName === "img") {
      node.properties = node.properties || {};
      node.properties.loading = "lazy";
      node.properties.decoding = "async";
    }
    const cls = node.properties?.className;
    const isKatexMathml =
      node.tagName === "span" &&
      ((Array.isArray(cls) && cls.includes("katex-mathml")) || cls === "katex-mathml");
    if (isKatexMathml) {
      node.properties = node.properties || {};
      node.properties["data-pagefind-ignore"] = "";
    }
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      walkHast(child);
    }
  }
}

export function rehypeExternalImages() {
  return (tree) => {
    walkHast(tree);
  };
}
