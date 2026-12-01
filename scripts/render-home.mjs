import { readFile } from 'node:fs/promises';
import { pastEvents, upcomingEvents } from '../data/home-events.mjs';

const root = new URL('../', import.meta.url);
const mobileMedia = '(max-width: 760px)';
const eventSizes = '(min-width: 1024px) 50vw, 100vw';
const upcomingSizes = 'calc(50vw - 26px)';
const fanRises = [0, 12, 32];
const arrow = className => `<svg${className ? ` class="${className}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>`;
const lazyImage = 'loading="lazy" decoding="async"';
const eventAsset = file => `assets/events/${file}`;

function escapeHtml(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

function srcset(manifest, path, version = '') {
  const entry = manifest[path];
  if (!entry?.variants?.length) throw new Error(`Missing image variants for ${path}`);
  return entry.variants.map(({ src, width }) => `${src}${version} ${width}w`).join(', ');
}

function imageSource(variants, sizes, media = '') {
  return `<source${media ? ` media="${media}"` : ''} type="image/webp" srcset="${escapeHtml(variants)}" sizes="${sizes}" />`;
}

function upcomingCard(event, mobileImages) {
  const { width, height, alt, original, version } = event.poster;
  const base = eventAsset(`upcoming/${event.id}`);
  const src = `${base}-${width}.webp`;
  const query = version ? `?v=${version}` : '';
  const variants = `${base}-320.webp${query} 320w, ${src}${query} ${width}w`;
  const href = original ? eventAsset(`upcoming/${original}`) : src;

  return `<article class="upcoming-card" id="upcoming-${escapeHtml(event.id)}">
    <a class="upcoming-poster" href="${escapeHtml(href)}" target="_blank" rel="noopener" aria-label="Открыть афишу «${escapeHtml(event.title)}» (в новой вкладке)"><picture>${imageSource(srcset(mobileImages, src, query), upcomingSizes, mobileMedia)}<img src="${escapeHtml(src + query)}" srcset="${escapeHtml(variants)}" sizes="(min-width: 1200px) 280px, (min-width: 761px) 44vw, ${upcomingSizes}" alt="${escapeHtml(alt)}" width="${width}" height="${height}" ${lazyImage} /></picture><span class="upcoming-poster-link">Открыть афишу ${arrow()}</span></a>
    <div class="upcoming-copy"><p class="upcoming-date"><time datetime="${escapeHtml(event.startsAt)}">${escapeHtml(event.date)}</time><span>${escapeHtml(event.time)}</span></p><h3>${escapeHtml(event.title)}</h3><p class="upcoming-description">${escapeHtml(event.description)}</p><p class="upcoming-place">${escapeHtml(event.place)}</p></div>
  </article>`;
}

function eventPicture(media, images, frame) {
  const original = eventAsset(media.image);
  const desktopSet = srcset(images.desktop, original);
  const { defaultSrc, width, height } = images.desktop[original];
  const sizes = frame?.sizes ?? eventSizes;
  const mobile = imageSource(srcset(images.mobile, original), sizes, mobileMedia);
  const desktop = imageSource(desktopSet, sizes);
  return `<picture class="responsive-media">${mobile}${desktop}<img src="${escapeHtml(defaultSrc)}" data-original-src="${escapeHtml(original)}" alt="${escapeHtml(media.alt)}" width="${frame?.width ?? width}" height="${frame?.height ?? height}" ${lazyImage} /></picture>`;
}

function posterFan(events, images) {
  const posters = events.map((event, index) => {
    const alt = event.poster.fanTitle ?? event.title;
    const offset = index - (events.length - 1) / 2;
    const rise = fanRises[Math.min(Math.floor(Math.abs(offset)), fanRises.length - 1)];
    return {
      label: escapeHtml(alt),
      href: `#${escapeHtml(event.id)}`,
      style: `--fan-angle: ${Math.ceil(offset * 5)}deg; --fan-rise: ${rise}px`,
      picture: eventPicture({ ...event.poster, alt }, images, { sizes: '180px', width: 180, height: 320 }),
    };
  });
  const group = duplicate => `<div class="poster-fan-group">${posters.map(({ label, href, style, picture }) => `<a class="poster-fan-link" href="${href}" aria-label="Подробнее: ${label}" style="${style}"${duplicate ? ' tabindex="-1" aria-hidden="true"' : ''}>${picture}<span class="poster-fan-cta">Подробнее ↗</span></a>`).join('')}</div>`;
  return `<div class="poster-fan" role="region" aria-label="Афиши мероприятий" tabindex="0"><div class="poster-fan-viewport"><div class="poster-fan-track">${group(false)}${group(true)}</div></div></div>`;
}

function eventVideo(video, images) {
  const poster = eventAsset(video.poster);
  const file = escapeHtml(eventAsset(video.file));
  const id = escapeHtml(video.captionId);
  const desktopPoster = images.desktop[poster]?.defaultSrc;
  const mobilePoster = images.mobile[poster]?.variants.at(-1)?.src;
  if (!desktopPoster || !mobilePoster) throw new Error(`Missing video posters for ${poster}`);

  return `<figure class="event-photo">
    <video class="event-video" controls playsinline preload="none" data-poster="${escapeHtml(desktopPoster)}" data-mobile-poster="${escapeHtml(mobilePoster)}" width="720" height="1280" aria-label="${escapeHtml(video.name)}" aria-describedby="${id}">
      <source src="${file}" type="video/mp4" />
      Ваш браузер не поддерживает видео. <a href="${file}">Открыть видеозапись</a>.
    </video>
    <figcaption id="${id}"><span>${escapeHtml(video.label)}</span>${escapeHtml(video.caption)}</figcaption>
  </figure>`;
}

const paragraphs = lines => lines.map(line => `<p>${escapeHtml(line)}</p>`).join('\n');
const photo = (media, images) => `<figure class="event-photo${media.className ? ` ${escapeHtml(media.className)}` : ''}">${eventPicture(media, images)}<figcaption>${escapeHtml(media.caption)}</figcaption></figure>`;

function pastCard(event, images) {
  const { cover, poster, overview, report, gallery, fact } = event;
  const media = gallery.photos.map(item => photo(item, images));
  if (gallery.video) media.unshift(eventVideo(gallery.video, images));

  return `<details class="event-card${event.className ? ` ${escapeHtml(event.className)}` : ''}" id="${escapeHtml(event.id)}">
    <summary class="event-cover">
      ${eventPicture(cover, images)}
      <div class="event-cover-copy">
        <p class="event-cover-date"><time datetime="${escapeHtml(event.date)}">${escapeHtml(event.dateLabel)}</time></p>
        <h3>${escapeHtml(event.title)}</h3>
        <p class="event-cover-lead">${escapeHtml(event.teaser)}</p>
        <span class="event-expand"><span class="when-closed">Подробнее</span><span class="when-open">Свернуть</span>${arrow('icon-arrow')}</span>
      </div>
    </summary>
    <div class="event-expanded">
      <div class="event-overview">
        <div class="event-overview-copy">
          <h4>${escapeHtml(overview.heading)}</h4>
          <dl class="event-facts">
            <div><dt>Когда</dt><dd><time datetime="${escapeHtml(event.startsAt)}">${escapeHtml(event.timeLabel)}</time>${escapeHtml(event.timeSuffix ?? '')}</dd></div>
            <div><dt>Где</dt><dd>${escapeHtml(event.venue)}</dd></div>
            <div><dt>${escapeHtml(fact.label)}</dt><dd>${escapeHtml(fact.value)}</dd></div>
          </dl>
          ${paragraphs(overview.paragraphs)}
        </div>
        <figure class="event-poster">
          <a href="${escapeHtml(eventAsset(poster.image))}" target="_blank" rel="noopener" aria-label="${escapeHtml(poster.label)}">
            ${eventPicture(poster, images)}
          </a>
          <figcaption>${escapeHtml(poster.caption)}</figcaption>
        </figure>
      </div>
      <div class="event-report">
        <h4>${escapeHtml(report.heading)}</h4>
        ${paragraphs(report.paragraphs)}
      </div>
      <div class="event-gallery ${escapeHtml(gallery.className)}" aria-label="${escapeHtml(gallery.label)}">
        ${media.join('\n')}
      </div>
      <button class="event-close" type="button" data-event-close>Свернуть мероприятие ↑</button>
    </div>
  </details>`;
}

export async function renderHome() {
  const read = path => readFile(new URL(path, root), 'utf8');
  const [template, desktop, mobile] = await Promise.all([
    read('index.html'),
    read('assets/site-images-v1/manifest.json').then(JSON.parse),
    read('assets/home-mobile-v3/manifest.json').then(JSON.parse),
  ]);
  const images = { desktop, mobile };
  const sections = {
    'upcoming-events': upcomingEvents.map(event => upcomingCard(event, mobile)).join('\n'),
    'poster-fan': posterFan(pastEvents.slice(-6), images),
    'past-events': pastEvents.map(event => pastCard(event, images)).join('\n'),
  };
  const inserted = new Set();
  const html = template.replace(/^[\t ]*<!-- home:([a-z-]+) -->(?=\r?$)/gm, (_, name) => {
    if (!Object.hasOwn(sections, name) || inserted.has(name)) throw new Error(`Unexpected home section: ${name}`);
    inserted.add(name);
    return sections[name].replace(/^[\t ]+/gm, '');
  });
  if (inserted.size !== Object.keys(sections).length) throw new Error('Missing home section in index.html');
  return html;
}
