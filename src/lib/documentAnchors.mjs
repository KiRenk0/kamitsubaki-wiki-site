// Sanitization prefixes authored IDs to prevent DOM clobbering. References
// must follow the same IDs, including footnotes and their accessible labels.
import { hasMeaningfulNodes } from './readerEnhancements.mjs';

export function namespaceDocumentAnchors(root, prefix) {
  const ids = new Map();
  for (const node of root.querySelectorAll('[id]')) {
    const old = node.id;
    node.id = prefix + old;
    ids.set(old,node.id);
  }
  for (const link of root.querySelectorAll('a[href^="#"]')) {
    const fragment = link.getAttribute('href').slice(1);
    let key = fragment;
    try { if (!ids.has(key)) key = decodeURIComponent(key); } catch {}
    if (ids.has(key)) link.setAttribute('href','#'+encodeURIComponent(ids.get(key)));
  }
  for (const node of root.querySelectorAll('[aria-labelledby],[aria-describedby],[aria-controls]')) {
    for (const attr of ['aria-labelledby','aria-describedby','aria-controls']) {
      if (node.hasAttribute(attr)) node.setAttribute(attr,node.getAttribute(attr).split(/\s+/).map(id=>ids.get(id)||id).join(' '));
    }
  }
}

function indexSections(sections) {
  let chapter = 0, section = 0;
  return new Map(sections.map(item=>{
    if (item.depth===2) { chapter++;section=0; }
    else if (item.depth===3) section++;
    return [chapter*10000+section,item];
  }));
}

export function parallelSectionPairs(primary,alternate) {
  const a = indexSections(primary), b = indexSections(alternate);
  return [...new Set([...a.keys(),...b.keys()])].sort((x,y)=>x-y)
    .map(key=>[a.get(key),b.get(key)])
    .filter(pair=>pair.some(hasMeaningfulNodes));
}

export default function rehypeDocumentAnchors({ prefix } = {}) {
  return (tree) => {
    if (!prefix) return;
    const ids = new Set();
    const visit = (node, callback) => {
      if (node.type === "element") callback(node);
      node.children?.forEach((child) => visit(child, callback));
    };
    visit(tree, (node) => {
      if (typeof node.properties?.id === "string") ids.add(node.properties.id);
    });
    const target = (value) =>
      ids.has(prefix + value) ? prefix + value : value;
    visit(tree, (node) => {
      const properties = node.properties;
      if (!properties) return;
      if (
        typeof properties.href === "string" &&
        properties.href.startsWith("#")
      ) {
        const original = properties.href.slice(1);
        try {
          // Markdown footnote IDs may themselves contain percent escapes;
          // authored HTML IDs may instead contain literal Unicode characters.
          const decoded = decodeURIComponent(original);
          const resolved = ids.has(prefix + original)
            ? prefix + original
            : target(decoded);
          if (ids.has(prefix + original) || resolved !== decoded)
            properties.href = "#" + encodeURIComponent(resolved);
        } catch {
          /* Keep malformed authored fragments unchanged. */
        }
      }
      for (const name of ["ariaDescribedBy", "ariaLabelledBy"]) {
        const value = properties[name];
        if (Array.isArray(value)) properties[name] = value.map(target);
        else if (typeof value === "string")
          properties[name] = value.split(/\s+/).map(target).join(" ");
      }
    });
  };
}
