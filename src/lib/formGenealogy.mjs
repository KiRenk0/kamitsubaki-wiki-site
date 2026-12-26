import { readFile } from 'node:fs/promises';
import { loadTaxonomy, featureText, galleryImageUrl } from './featureData.mjs';
import { eventEra } from './chronicleTimeline.mjs';
import { GALLERY_PUBLIC_ORIGIN } from './galleryConfig.mjs';
import publicationManifest from '../../gallery-publication-manifest.json' with { type: 'json' };
import galleryEntities from '../data/gallery-entities.json' with { type: 'json' };

let gallerySources;
export function loadFormSources() {
  return gallerySources ??= Promise.all([
    loadTaxonomy('forms'),
    import.meta.env?.PROD ? publicationManifest : readFile(new URL('../../gallery-publication-manifest.json', import.meta.url), 'utf8').then(JSON.parse),
  ]).then(([taxonomy, publication]) => ({ taxonomy, publication: publication.items }));
}

function reference(registry, id, locale, expected) {
  const entry = id && registry.resolveEntity(id, locale);
  if (!entry || !expected.includes(entry.data.entityType)) return;
  return { name: entry.data.name || entry.data.title || id, url: entry.url, date: entry.data.dateRange?.start };
}

export function resolveFormGenealogy({ entry, locale, registry, feature, taxonomy, publication = [] }) {
  const { id, forms, tags = [] } = entry.data;
  const canonicalForms = registry.entities?.get(id)?.get('zh')?.data.forms;
  const authored = forms?.length ? forms : canonicalForms || [];
  const known = taxonomy.values || [];
  const galleryEntity = galleryEntities.find(item => item.id === id);
  const images = [
    ...feature.gallery.filter(item => item.subject === id || item.characters?.includes(id)),
    ...publication.filter(item => item.metadata?.entityIds?.includes(id)).map(item => ({
      ...item.metadata, image: { src: item.sourceUrl, thumbnail: item.metadata.thumbnail },
    })),
  ];
  const knownTags = galleryEntity?.tags || [];
  const galleryForms = images.flatMap(item => [item.form, ...(item.tags || [])]);
  const ids = new Set([...authored.map(item => item.formId), ...known.filter(form =>
    form.startsWith(id + '-') || tags.includes(form) || knownTags.includes(form) || galleryForms.includes(form))]);
  const events = feature.footprints(id);
  return [...ids].map(formId => {
    const form = authored.find(item => item.formId === formId) || {};
    const galleryTag = form.galleryTag || formId;
    const related = images.filter(item => item.form === galleryTag || item.tags?.includes(galleryTag));
    const event = events.find(item => item.form === formId || item.tags?.includes(formId) ||
      item.related?.some(ref => ref.entity === id && ref.form === formId));
    const live = reference(registry, form.debutLiveSlug || event?.related?.find(ref =>
      registry.resolveEntity(ref.entity, locale)?.data.entityType === 'live-event')?.entity, locale, ['live-event']);
    const date = form.debutDate || live?.date || event?.date.start;
    const era = form.era || event?.era || (date && eventEra({ date: { start: date } }, feature.eras));
    const label = form.label || featureText(taxonomy.labels?.[formId], locale)?.title || formId;
    const gallery = galleryEntity && related.length>0 && `/${locale}/gallery/?${new URLSearchParams({ entity:id, [related.some(item=>item.tags?.includes(galleryTag)) ? 'tag' : 'form']:galleryTag })}`;
    const pictures = related.flatMap(item => {
      const src = item.image?.src && galleryImageUrl(item.image.src, GALLERY_PUBLIC_ORIGIN);
      if (!src) return [];
      const thumbnail = item.image.thumbnail && galleryImageUrl(item.image.thumbnail, GALLERY_PUBLIC_ORIGIN);
      const width = Number(item.image.width || item.width);
      const height = Number(item.image.height || item.height);
      const hasSize = Number.isFinite(width) && Number.isFinite(height) && width>0 && height>0;
      return [{ src, thumbnail: thumbnail || src, title: featureText(item.text, locale)?.title || item.title || label,
        width:hasSize ? width : undefined, height:hasSize ? height : undefined }];
    }).slice(0, 6);
    return {
      id: formId, label, summary: form.summary, date, era, live, gallery, pictures,
      illustrator: reference(registry, form.illustratorSlug, locale, ['person','virtual-avatar']),
      illustratorName: form.illustrator,
      songs: (form.representativeSongs || []).flatMap(song => {
        const entry = reference(registry, song, locale, ['work-track']);
        return entry ? [entry] : [];
      }),
    };
  }).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.id.localeCompare(b.id));
}
