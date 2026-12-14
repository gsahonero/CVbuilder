/**
 * CVbuilder Free Online Translation Engine
 * Mirrors the zero-config remote LaTeX compilation model using free public
 * translation services (MyMemory default, Google Translate GTX optional).
 * Includes smart CV field filtering, line/sentence chunking, deduplication,
 * progress reporting, and cancellation support.
 */
var FreeTranslator = (function() {
  var _cache = {};

  var SERVICES = {
    mymemory: {
      id: 'mymemory',
      name: 'MyMemory (Free)',
      host: 'api.mymemory.translated.net',
      maxChunkChars: 420
    },
    google_gtx: {
      id: 'google_gtx',
      name: 'Google Translate (Free)',
      host: 'translate.googleapis.com',
      maxChunkChars: 1400
    }
  };

  // Keys that should never be translated (identifiers, contacts, metadata, proper names)
  var SKIP_KEYS = {
    email: true,
    phone: true,
    telephone: true,
    homepage: true,
    website: true,
    url: true,
    link: true,
    linkedin: true,
    github: true,
    gitlab: true,
    orcid: true,
    scholar: true,
    twitter: true,
    photo: true,
    image: true,
    avatar: true,
    picture: true,
    firstname: true,
    lastname: true,
    full_name: true,
    authors: true,
    doi: true,
    isbn: true,
    issn: true,
    id: true,
    selected: true,
    lang: true,
    language_code: true,
    _idx: true,
    instances: true,
    templates: true,
    _templates: true,
    _style: true,
    _hiddenfields: true,
    _sections: true,
    _propertynames: true,
    _sectionorder: true,
    _activeinstancename: true,
    all_sections: true,
    labels: true,
    theme: true,
    sections: true
  };

  // Top-level metadata keys that are never rendered as CV sections (mirrors compiler.js ignoreKeys)
  var NON_SECTION_TOP_KEYS = {
    research_interests: true,
    _templates: true,
    templates: true,
    _hiddenfields: true,
    all_sections: true,
    labels: true,
    theme: true,
    sections: true,
    instances: true,
    _style: true,
    _sections: true,
    _propertynames: true,
    _sectionorder: true,
    _activeinstancename: true
  };

  // Date keys that should only be translated if they contain alphabetic words (e.g. "Present", "Jan 2020")
  var DATE_KEYS = {
    start: true,
    end: true,
    date: true,
    year: true
  };

  // High-accuracy CV heading & common term glossary to prevent machine-translator
  // mistranslations of short standalone headings (e.g. "Languages" -> "Habla", "Education" -> "Servicios de educación").
  var CV_GLOSSARY = {
    'education': { es: 'Educación', en: 'Education', fr: 'Formation', de: 'Ausbildung', pt: 'Educação', it: 'Istruzione' },
    'educación': { en: 'Education', es: 'Educación', fr: 'Formation', de: 'Ausbildung', pt: 'Educação', it: 'Istruzione' },
    'work experience': { es: 'Experiencia Laboral', en: 'Work Experience', fr: 'Expérience Professionnelle', de: 'Berufserfahrung', pt: 'Experiência Profissional', it: 'Esperienza Lavorativa' },
    'experiencia laboral': { en: 'Work Experience', es: 'Experiencia Laboral', fr: 'Expérience Professionnelle', de: 'Berufserfahrung', pt: 'Experiência Profissional', it: 'Esperienza Lavorativa' },
    'experience': { es: 'Experiencia', en: 'Experience', fr: 'Expérience', de: 'Erfahrung', pt: 'Experiência', it: 'Esperienza' },
    'research experience': { es: 'Experiencia de Investigación', en: 'Research Experience', fr: 'Expérience de Recherche', de: 'Forschungserfahrung', pt: 'Experiência de Pesquisa', it: 'Esperienza di Ricerca' },
    'teaching experience': { es: 'Experiencia Docente', en: 'Teaching Experience', fr: 'Expérience d\'Enseignement', de: 'Lehrerfahrung', pt: 'Experiência Docente', it: 'Esperienza Didattica' },
    'teaching': { es: 'Docencia', en: 'Teaching', fr: 'Enseignement', de: 'Lehre', pt: 'Docência', it: 'Didattica' },
    'publications': { es: 'Publicaciones', en: 'Publications', fr: 'Publications', de: 'Publikationen', pt: 'Publicações', it: 'Pubblicazioni' },
    'publicaciones': { en: 'Publications', es: 'Publicaciones', fr: 'Publications', de: 'Publikationen', pt: 'Publicações', it: 'Pubblicazioni' },
    'abstracts': { es: 'Resúmenes y Ponencias', en: 'Abstracts', fr: 'Résumés', de: 'Abstracts', pt: 'Resumos', it: 'Abstract' },
    'awards': { es: 'Premios y Distinciones', en: 'Awards', fr: 'Prix et Distinctions', de: 'Auszeichnungen', pt: 'Prêmios e Distinções', it: 'Premi e Riconoscimenti' },
    'awards & honors': { es: 'Premios y Distinciones', en: 'Awards & Honors', fr: 'Prix et Distinctions', de: 'Auszeichnungen', pt: 'Prêmios e Honrarias', it: 'Premi e Riconoscimenti' },
    'awards and honors': { es: 'Premios y Distinciones', en: 'Awards and Honors', fr: 'Prix et Distinctions', de: 'Auszeichnungen', pt: 'Prêmios e Honrarias', it: 'Premi e Riconoscimenti' },
    'skills': { es: 'Habilidades', en: 'Skills', fr: 'Compétences', de: 'Fähigkeiten', pt: 'Habilidades', it: 'Competenze' },
    'habilidades': { en: 'Skills', es: 'Habilidades', fr: 'Compétences', de: 'Fähigkeiten', pt: 'Habilidades', it: 'Competenze' },
    'languages': { es: 'Idiomas', en: 'Languages', fr: 'Langues', de: 'Sprachen', pt: 'Idiomas', it: 'Lingue' },
    'idiomas': { en: 'Languages', es: 'Idiomas', fr: 'Langues', de: 'Sprachen', pt: 'Idiomas', it: 'Lingue' },
    'projects': { es: 'Proyectos', en: 'Projects', fr: 'Projets', de: 'Projekte', pt: 'Projetos', it: 'Progetti' },
    'proyectos': { en: 'Projects', es: 'Proyectos', fr: 'Projets', de: 'Projekte', pt: 'Projetos', it: 'Progetti' },
    'continuing education': { es: 'Formación Continua', en: 'Continuing Education', fr: 'Formation Continue', de: 'Weiterbildung', pt: 'Educação Continuada', it: 'Formazione Continua' },
    'programming': { es: 'Programación', en: 'Programming', fr: 'Programmation', de: 'Programmierung', pt: 'Programação', it: 'Programmazione' },
    'tools': { es: 'Herramientas', en: 'Tools', fr: 'Outils', de: 'Werkzeuge', pt: 'Ferramentas', it: 'Strumenti' },
    'present': { es: 'Actualidad', en: 'Present', fr: 'Présent', de: 'Heute', pt: 'Atual', it: 'Presente' },
    'actualidad': { en: 'Present', es: 'Actualidad', fr: 'Présent', de: 'Heute', pt: 'Atual', it: 'Presente' }
  };

  function lookupGlossary(text, targetLang) {
    if (!text || !targetLang) return null;
    var norm = text.trim().toLowerCase().replace(/\s+/g, ' ');
    var entry = CV_GLOSSARY[norm];
    return (entry && entry[targetLang]) ? entry[targetLang] : null;
  }

  function getServiceInfo(serviceId) {
    return SERVICES[serviceId] || SERVICES.mymemory;
  }

  function isTranslatablePath(path) {
    if (!path || typeof path !== 'string') return false;
    var parts = path.split('.');
    var topKey = parts[0].toLowerCase();
    var leafKey = parts[parts.length - 1].toLowerCase();
    if (SKIP_KEYS[topKey] || NON_SECTION_TOP_KEYS[topKey] || topKey.indexOf('_') === 0) return false;
    if (SKIP_KEYS[leafKey] || leafKey.indexOf('_') === 0) return false;
    return true;
  }

  function shouldSkipValue(key, val, path) {
    if (typeof val !== 'string') return true;
    var trimmed = val.trim();
    if (!trimmed || trimmed.length < 2) return true;

    var lowerKey = String(key || '').toLowerCase();
    if (SKIP_KEYS[lowerKey] || lowerKey.indexOf('_') === 0) return true;

    // Skip URLs, domains, emails, file paths
    if (/^https?:\/\//i.test(trimmed) || /^www\./i.test(trimmed)) return true;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return true;
    if (/^[a-z0-9][a-z0-9.-]*\.(dev|io|com|org|net|edu|gov|ai|co|me|app|xyz)(\/\S*)?$/i.test(trimmed)) return true;
    if (/^[a-zA-Z0-9_\-./\\]+\.(png|jpg|jpeg|gif|webp|svg|pdf|eps)$/i.test(trimmed)) return true;

    // Skip pure numbers, years, scores, phone numbers, punctuation
    if (!/[a-zA-ZáéíóúÁÉÍÓÚñÑüÜàèìòùÀÈÌÒÙçÇ]/.test(trimmed)) return true;

    // For date keys, only translate if there is at least a 3-letter word (e.g., "Present", "Current", "May", "Actualidad")
    if (DATE_KEYS[lowerKey] && !/[a-zA-ZáéíóúÁÉÍÓÚñÑüÜ]{3,}/.test(trimmed)) {
      return true;
    }

    return false;
  }

  function splitIntoChunks(text, maxChars) {
    if (text.length <= maxChars) return [text];

    var chunks = [];
    // Split by sentences first while preserving punctuation/spaces
    var sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
    var current = '';

    for (var i = 0; i < sentences.length; i++) {
      var seg = sentences[i];
      if ((current + seg).length <= maxChars) {
        current += seg;
      } else {
        if (current) chunks.push(current);
        if (seg.length <= maxChars) {
          current = seg;
        } else {
          // Hard split on spaces for very long sentences without punctuation
          var words = seg.split(/(\s+)/);
          current = '';
          for (var w = 0; w < words.length; w++) {
            if ((current + words[w]).length <= maxChars) {
              current += words[w];
            } else {
              if (current) chunks.push(current);
              current = words[w];
            }
          }
        }
      }
    }
    if (current) chunks.push(current);
    return chunks;
  }

  async function translateChunkMyMemory(text, sourceLang, targetLang, signal) {
    var src = (sourceLang && sourceLang !== 'all' && sourceLang !== 'auto') ? sourceLang : (targetLang === 'es' ? 'en' : 'es');
    var langpair = encodeURIComponent(src + '|' + targetLang);
    var url = 'https://api.mymemory.translated.net/get?q=' + encodeURIComponent(text) + '&langpair=' + langpair;

    var res = await fetch(url, { signal: signal });
    if (!res.ok) {
      throw new Error('MyMemory server error: ' + res.status + ' ' + res.statusText);
    }
    var json = await res.json();
    if (json.quotaFinished === true || json.responseStatus === 429) {
      throw new Error('MyMemory daily free quota exceeded. Try again later or switch translation service.');
    }
    if (json.responseStatus && Number(json.responseStatus) !== 200) {
      throw new Error('MyMemory error (' + json.responseStatus + '): ' + (json.responseDetails || 'Translation failed'));
    }
    var out = (json.responseData && typeof json.responseData.translatedText === 'string')
      ? json.responseData.translatedText
      : text;

    if (/^MYMEMORY WARNING:/i.test(out)) {
      throw new Error(out);
    }
    return out;
  }

  async function translateChunkGoogleGtx(text, sourceLang, targetLang, signal) {
    var src = (sourceLang && sourceLang !== 'all') ? sourceLang : 'auto';
    var url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl='
      + encodeURIComponent(src)
      + '&tl=' + encodeURIComponent(targetLang)
      + '&dt=t&q=' + encodeURIComponent(text);

    var res = await fetch(url, { signal: signal });
    if (res.status === 429) {
      throw new Error('Google Translate rate limit (429). Please switch to MyMemory or try again later.');
    }
    if (!res.ok) {
      throw new Error('Google Translate error: ' + res.status + ' ' + res.statusText);
    }
    var json = await res.json();
    if (Array.isArray(json) && Array.isArray(json[0])) {
      return json[0].map(function(seg) { return seg && seg[0] ? seg[0] : ''; }).join('');
    }
    return text;
  }

  /**
   * Cleans up common machine-translation punctuation artifacts (mismatched curly
   * quotes like `"San Pablo”`, accidental trailing colons/periods that break
   * moderncv's `, ` separators, etc.) while preserving intentional punctuation.
   */
  function postProcessTranslation(orig, translated) {
    if (typeof translated !== 'string' || !translated) return translated;
    var out = translated.trim();
    var src = typeof orig === 'string' ? orig.trim() : '';

    // Normalize mismatched straight+curly double quotes (e.g. `"San Pablo”` -> `"San Pablo"`)
    if ((out.indexOf('"') !== -1 && (out.indexOf('”') !== -1 || out.indexOf('“') !== -1))) {
      out = out.replace(/[“”]/g, '"');
    }

    // Strip accidental trailing colon/period added by MT when source did not end with one
    if (src && !/[:.!?]$/.test(src)) {
      out = out.replace(/[:.]+$/g, '').trim();
    }

    return out;
  }

  async function translateSingleLine(line, sourceLang, targetLang, serviceId, signal) {
    if (!line || !line.trim()) return line;

    // Preserve leading bullet marker (e.g. "- ", "* ", "• ")
    var bulletMatch = line.match(/^(\s*(?:[-*•]\s+))([\s\S]+)$/);
    var prefix = '';
    var body = line;
    if (bulletMatch) {
      prefix = bulletMatch[1];
      body = bulletMatch[2];
    }

    var cacheKey = serviceId + '|' + sourceLang + '|' + targetLang + '|' + body;
    if (_cache[cacheKey] !== undefined) {
      return prefix + _cache[cacheKey];
    }

    var svc = getServiceInfo(serviceId);
    var chunks = splitIntoChunks(body, svc.maxChunkChars);
    var translatedChunks = [];

    for (var i = 0; i < chunks.length; i++) {
      if (signal && signal.aborted) {
        throw new Error('ABORTED');
      }
      var c = chunks[i];
      var t;
      if (serviceId === 'google_gtx') {
        t = await translateChunkGoogleGtx(c, sourceLang, targetLang, signal);
      } else {
        t = await translateChunkMyMemory(c, sourceLang, targetLang, signal);
      }
      translatedChunks.push(t);
      if (chunks.length > 1 && i < chunks.length - 1) {
        await new Promise(function(r) { setTimeout(r, 120); });
      }
    }

    var joined = postProcessTranslation(body, translatedChunks.join(' ').replace(/\s{2,}/g, ' ').trim());
    _cache[cacheKey] = joined;
    return prefix + joined;
  }

  async function translateText(text, sourceLang, targetLang, serviceId, signal) {
    if (typeof text !== 'string' || !text.trim()) return text;
    serviceId = serviceId || 'mymemory';

    var glossaryHit = lookupGlossary(text, targetLang);
    if (glossaryHit) return glossaryHit;

    var fullCacheKey = 'FULL|' + serviceId + '|' + sourceLang + '|' + targetLang + '|' + text;
    if (_cache[fullCacheKey] !== undefined) {
      return _cache[fullCacheKey];
    }

    // Preserve multi-line structure (bullets / paragraphs)
    if (text.indexOf('\n') !== -1) {
      var lines = text.split(/\r?\n/);
      var outLines = [];
      for (var i = 0; i < lines.length; i++) {
        if (signal && signal.aborted) throw new Error('ABORTED');
        if (!lines[i].trim()) {
          outLines.push(lines[i]);
        } else {
          outLines.push(await translateSingleLine(lines[i], sourceLang, targetLang, serviceId, signal));
          if (i < lines.length - 1) {
            await new Promise(function(r) { setTimeout(r, 90); });
          }
        }
      }
      var multiResult = outLines.join('\n');
      _cache[fullCacheKey] = multiResult;
      return multiResult;
    }

    var singleResult = await translateSingleLine(text, sourceLang, targetLang, serviceId, signal);
    _cache[fullCacheKey] = singleResult;
    return singleResult;
  }

  function formatKeyLabel(key) {
    return String(key || '')
      .replace(/_/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\b\w/g, function(c) { return c.toUpperCase(); });
  }

  /**
   * Dynamically derives a concise, human-readable label for any CV item object
   * without hardcoding section schemas.
   */
  function deriveItemLabel(item, index) {
    if (typeof item === 'string') {
      var s = item.trim();
      return s.length > 65 ? (s.slice(0, 62) + '...') : s;
    }
    if (!item || typeof item !== 'object') {
      return '#' + (index + 1);
    }

    var parts = [];
    var keys = Object.keys(item);
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      var lk = k.toLowerCase();
      if (SKIP_KEYS[lk] || DATE_KEYS[lk] || lk.indexOf('_') === 0) continue;
      var v = item[k];
      if (typeof v !== 'string') continue;
      var trimmed = v.trim();
      if (!trimmed) continue;
      if (/^https?:\/\//i.test(trimmed) || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) continue;
      var firstLine = trimmed.split(/\r?\n/)[0].replace(/^\s*[-*•]\s+/, '').trim();
      if (!firstLine) continue;
      parts.push(firstLine);
      if (parts.length >= 2) break;
    }

    if (!parts.length) return '#' + (index + 1);
    var combined = parts.join(' — ');
    return combined.length > 82 ? (combined.slice(0, 79) + '...') : combined;
  }

  /**
   * Checks whether a given CV path (section, item, or field) is actually visible/displayed,
   * mirroring compiler.js's isFieldVisible() + renderAutoSectionHtml() rules.
   */
  function isNodeVisible(path, visibilityCtx, itemObj, secKey, idx) {
    if (!visibilityCtx) return true;
    var instVis = visibilityCtx.instanceVisibility || null;
    var hiddenFields = visibilityCtx.hiddenFields || null;
    var sectionsMeta = visibilityCtx.sections || null;
    var langFilter = visibilityCtx.langFilter || null;

    if (secKey) {
      if (sectionsMeta && sectionsMeta[secKey] && sectionsMeta[secKey].include === false) return false;
      if (instVis && instVis[secKey] === false) return false;
    }

    if (typeof idx === 'number' && secKey) {
      var itemPath = secKey + '.' + idx;
      if (instVis) {
        if (Array.isArray(instVis[secKey]) && instVis[secKey][idx] === false) return false;
        if (instVis[itemPath] === false) return false;
        if (itemObj && itemObj.id && instVis[secKey + '.' + itemObj.id] === false) return false;
      }
      if (hiddenFields && hiddenFields[itemPath]) return false;
      if (itemObj && typeof itemObj === 'object') {
        if (itemObj.selected === false) return false;
        if (langFilter && langFilter !== 'all' && itemObj.lang && itemObj.lang !== 'all' && itemObj.lang !== langFilter) {
          return false;
        }
      }
    }

    if (path) {
      if (instVis && instVis[path] !== undefined) {
        return instVis[path] !== false;
      }
      if (instVis && itemObj && itemObj.id && secKey && typeof idx === 'number') {
        var idxPrefix = secKey + '.' + idx;
        if (path.indexOf(idxPrefix + '.') === 0) {
          var idPath = secKey + '.' + itemObj.id + path.slice(idxPrefix.length);
          if (instVis[idPath] !== undefined) return instVis[idPath] !== false;
        }
      }
      if (hiddenFields && hiddenFields[path] !== undefined) {
        return !hiddenFields[path];
      }
    }

    return true;
  }

  /**
   * Collects all translatable { path, value } entries from a CV data object or subtree,
   * strictly skipping any content that is hidden / not displayed.
   */
  function collectTranslatableFields(cvObj, basePath, baseKey, visibilityCtx, rootItemObj, rootSecKey, rootIdx) {
    var fields = [];

    function walk(node, path, keyName, curItemObj, curSecKey, curIdx) {
      if (path && !isNodeVisible(path, visibilityCtx, curItemObj, curSecKey, curIdx)) {
        return;
      }
      if (typeof node === 'string') {
        if (!shouldSkipValue(keyName, node, path)) {
          fields.push({ path: path, value: node });
        }
      } else if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) {
          var elItem = node[i];
          if (elItem && typeof elItem === 'object' && elItem.selected === false) continue;
          var elPath = path ? (path + '.' + i) : String(i);
          var isTopArr = (path === keyName);
          var nextItem = isTopArr ? elItem : curItemObj;
          var nextSec = isTopArr ? keyName : curSecKey;
          var nextIdx = isTopArr ? i : curIdx;
          if (!isNodeVisible(elPath, visibilityCtx, nextItem, nextSec, nextIdx)) continue;
          walk(elItem, elPath, keyName, nextItem, nextSec, nextIdx);
        }
      } else if (node && typeof node === 'object') {
        var keys = Object.keys(node);
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          var lk = key.toLowerCase();
          if (SKIP_KEYS[lk] || key.indexOf('_') === 0) continue;
          if (!path && NON_SECTION_TOP_KEYS[lk]) continue;
          var childPath = path ? (path + '.' + key) : key;
          var nextSecKey = !path ? key : curSecKey;
          if (!path && !isNodeVisible(childPath, visibilityCtx, null, key, null)) continue;
          walk(node[key], childPath, key, curItemObj, nextSecKey, curIdx);
        }
      }
    }

    walk(cvObj, basePath || '', baseKey || '', rootItemObj || null, rootSecKey || null, typeof rootIdx === 'number' ? rootIdx : null);
    return fields;
  }

  /**
   * Returns only the propertyNames keys that are actually rendered as labels
   * in the compiled CV output (mirrors compiler.js renderAutoSectionHtml / renderAutoSectionLatex):
   * - Array sections NEVER render propertyNames (their keys are editor form mechanics only).
   * - Non-basics Object sections (e.g. skills or custom key-value sections) render ONLY
   *   direct 2-segment child keys (secKey.childKey) that have visible, non-empty content.
   */
  function getRenderedPropKeysForSection(secKey, node, propNamesIn, visCtx) {
    if (!propNamesIn || !node || typeof node !== 'object' || Array.isArray(node)) return [];
    if (secKey.toLowerCase() === 'basics') return [];

    var result = [];
    var directKeys = Object.keys(node);
    for (var i = 0; i < directKeys.length; i++) {
      var g = directKeys[i];
      var lg = g.toLowerCase();
      if (SKIP_KEYS[lg] || g.indexOf('_') === 0) continue;

      var fullPath = secKey + '.' + g;
      if (!isNodeVisible(fullPath, visCtx, null, secKey, null)) continue;

      // Ensure the group actually has visible content rendered in the CV
      var val = node[g];
      if (val === null || val === undefined || val === '') continue;
      if (Array.isArray(val)) {
        var hasAnyVisible = val.some(function(elItem, idx) {
          return isNodeVisible(fullPath + '.' + idx, visCtx, elItem, secKey, idx);
        });
        if (!hasAnyVisible) continue;
      }

      if (typeof propNamesIn[fullPath] === 'string' && propNamesIn[fullPath].trim().length > 0) {
        result.push(fullPath);
      }
    }
    return result;
  }

  /**
   * Dynamically inspects a CV object and builds a generalized tree of
   * currently displayed/visible translatable sections and their child elements.
   * Zero hardcoded section names.
   */
  function inspectTranslatableTree(cvData, sectionsIn, propNamesIn, visibilityCtx) {
    cvData = cvData || {};
    sectionsIn = sectionsIn || {};
    propNamesIn = propNamesIn || {};
    var visCtx = visibilityCtx || { sections: sectionsIn };
    if (!visCtx.sections) visCtx.sections = sectionsIn;

    var tree = [];
    var seenKeys = {};

    // Respect section order if sectionsIn defines it, then append any remaining keys in cvData
    var orderedKeys = Object.keys(sectionsIn).concat(Object.keys(cvData));

    for (var i = 0; i < orderedKeys.length; i++) {
      var secKey = orderedKeys[i];
      if (seenKeys[secKey]) continue;
      seenKeys[secKey] = true;

      var lowerSec = secKey.toLowerCase();
      if (SKIP_KEYS[lowerSec] || NON_SECTION_TOP_KEYS[lowerSec] || secKey.indexOf('_') === 0) continue;
      if (!(secKey in cvData)) continue;

      if (!isNodeVisible(secKey, visCtx, null, secKey, null)) continue;

      var secMeta = sectionsIn[secKey];
      var node = cvData[secKey];
      // "basics" is never rendered as a section title in the compiled CV
      var secTitleVal = (lowerSec !== 'basics' && secMeta && typeof secMeta.title === 'string' && secMeta.title.trim())
        ? secMeta.title.trim()
        : '';
      var displayTitle = secTitleVal || formatKeyLabel(secKey);

      var items = [];

      // Only include propertyNames that are actually rendered as labels in the compiled CV
      var secPropKeys = getRenderedPropKeysForSection(secKey, node, propNamesIn, visCtx);

      if (Array.isArray(node)) {
        for (var idx = 0; idx < node.length; idx++) {
          var elItem = node[idx];
          var itemPath = secKey + '.' + idx;
          if (!isNodeVisible(itemPath, visCtx, elItem, secKey, idx)) continue;
          var itemFields = collectTranslatableFields(elItem, itemPath, secKey, visCtx, elItem, secKey, idx);
          if (itemFields.length > 0) {
            items.push({
              id: itemPath,
              kind: 'item',
              label: deriveItemLabel(elItem, idx),
              fields: itemFields
            });
          }
        }
      } else if (node && typeof node === 'object') {
        var subKeys = Object.keys(node);
        for (var sk = 0; sk < subKeys.length; sk++) {
          var subKey = subKeys[sk];
          if (SKIP_KEYS[subKey.toLowerCase()] || subKey.indexOf('_') === 0) continue;
          var subPath = secKey + '.' + subKey;
          if (!isNodeVisible(subPath, visCtx, null, secKey, null)) continue;
          var subFields = collectTranslatableFields(node[subKey], subPath, subKey, visCtx, null, secKey, null);
          if (subFields.length > 0) {
            var previewVal = '';
            if (typeof node[subKey] === 'string') {
              previewVal = node[subKey].trim().split(/\r?\n/)[0];
            } else if (Array.isArray(node[subKey])) {
              previewVal = subFields.map(function(sf) { return sf.value; }).join(', ');
            }
            var shortPrev = previewVal.length > 52 ? (previewVal.slice(0, 49) + '...') : previewVal;
            var groupDisplay = (secPropKeys.indexOf(subPath) !== -1 && propNamesIn[subPath])
              ? propNamesIn[subPath].trim()
              : formatKeyLabel(subKey);
            items.push({
              id: subPath,
              kind: 'field',
              propKey: secPropKeys.indexOf(subPath) !== -1 ? subPath : null,
              label: groupDisplay + (shortPrev ? ': ' + shortPrev : ''),
              fields: subFields
            });
          }
        }
      } else if (typeof node === 'string' && !shouldSkipValue(secKey, node, secKey)) {
        var strPrev = node.trim().split(/\r?\n/)[0];
        items.push({
          id: secKey,
          kind: 'field',
          label: strPrev.length > 65 ? (strPrev.slice(0, 62) + '...') : strPrev,
          fields: [{ path: secKey, value: node }]
        });
      }

      // Include any remaining rendered propertyNames not already attached to a field item
      var coveredPropKeys = {};
      items.forEach(function(it) { if (it.propKey) coveredPropKeys[it.propKey] = true; });
      for (var p = 0; p < secPropKeys.length; p++) {
        var pKey = secPropKeys[p];
        if (coveredPropKeys[pKey]) continue;
        var pKeyFmt = formatKeyLabel(pKey.split('.').pop());
        var pVal = propNamesIn[pKey].trim();
        var pLabel = (pKeyFmt.toLowerCase() === pVal.toLowerCase()) ? pVal : (pKeyFmt + ': ' + pVal);
        items.push({
          id: '__prop__:' + pKey,
          kind: 'prop',
          propKey: pKey,
          label: pLabel,
          fields: []
        });
      }

      // Only include a section if it actually has visible content to display
      var hasVisibleContent = items.length > 0;
      if (!hasVisibleContent) continue;

      var totalFieldCount = items.reduce(function(sum, it) {
        return sum + (it.kind === 'prop' ? 1 : it.fields.length);
      }, 0) + (secTitleVal ? 1 : 0);

      tree.push({
        key: secKey,
        title: displayTitle,
        hasSectionTitle: !!secTitleVal,
        sectionTitleValue: secTitleVal,
        type: Array.isArray(node) ? 'array' : 'object',
        items: items,
        totalFields: totalFieldCount
      });
    }

    return tree;
  }

  function isPathExcluded(path, excludedPaths) {
    if (!excludedPaths) return false;
    if (excludedPaths[path]) return true;
    // Check prefix match (e.g. excluding "publications" or "publications.0" skips "publications.0.title")
    var parts = path.split('.');
    var prefix = '';
    for (var i = 0; i < parts.length - 1; i++) {
      prefix = prefix ? (prefix + '.' + parts[i]) : parts[i];
      if (excludedPaths[prefix]) return true;
    }
    return false;
  }

  /**
   * Translates CV fields, section titles, and custom property names.
   * @param {Object} options
   *   - cvData: resolved CV data object (without instances/templates)
   *   - sections: state.sections object (optional)
   *   - propertyNames: state.propertyNames / activeInstance.propertyNames (optional)
   *   - excludedPaths: { [path]: true } map of section/item/field paths to skip (optional)
   *   - excludedSectionTitles: { [secKey]: true } map of section headings to skip (optional)
   *   - excludedPropKeys: { [propKey]: true } map of propertyNames keys to skip (optional)
   *   - sourceLang: 'en' | 'es' | 'auto'
   *   - targetLang: 'es' | 'en'
   *   - service: 'mymemory' | 'google_gtx'
   *   - onProgress: function(done, total, currentLabel)
   *   - signal: AbortSignal (optional)
   * @returns {Promise<{ overwrites: Object, sections: Object, propertyNames: Object, translatedCount: number }>}
   */
  async function translateCvPayload(options) {
    var cvData = options.cvData || {};
    var sectionsIn = options.sections || {};
    var propNamesIn = options.propertyNames || {};
    var excludedPaths = options.excludedPaths || null;
    var excludedSectionTitles = options.excludedSectionTitles || null;
    var excludedPropKeys = options.excludedPropKeys || null;
    var visibilityCtx = options.visibilityCtx || { sections: sectionsIn };
    if (!visibilityCtx.sections) visibilityCtx.sections = sectionsIn;
    var sourceLang = options.sourceLang || (options.targetLang === 'es' ? 'en' : 'es');
    var targetLang = options.targetLang || 'es';
    var service = options.service || 'mymemory';
    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : function() {};
    var signal = options.signal;

    var fields = collectTranslatableFields(cvData, '', '', visibilityCtx).filter(function(f) {
      return !isPathExcluded(f.path, excludedPaths);
    });

    // Build set of sections and rendered prop keys that actually have visible content
    var visibleTree = inspectTranslatableTree(cvData, sectionsIn, propNamesIn, visibilityCtx);
    var visibleSecMap = {};
    var renderedPropKeyMap = {};
    visibleTree.forEach(function(s) {
      visibleSecMap[s.key] = true;
      s.items.forEach(function(it) {
        if (it.propKey) {
          renderedPropKeyMap[it.propKey] = true;
        }
      });
    });

    // Collect section titles to translate (only for visible sections with content; never "basics")
    var sectionTasks = [];
    Object.keys(sectionsIn).forEach(function(secKey) {
      if (secKey.toLowerCase() === 'basics') return;
      if (!visibleSecMap[secKey]) return;
      if (excludedSectionTitles && excludedSectionTitles[secKey]) return;
      var sec = sectionsIn[secKey];
      if (sec && sec.include === false) return;
      if (sec && typeof sec.title === 'string' && sec.title.trim()) {
        sectionTasks.push({ key: secKey, value: sec.title });
      }
    });

    // Collect ONLY rendered propertyNames (e.g. visible key-value group labels like skills.programming)
    var propTasks = [];
    Object.keys(renderedPropKeyMap).forEach(function(pKey) {
      if (excludedPropKeys && excludedPropKeys[pKey]) return;
      if (isPathExcluded(pKey, excludedPaths)) return;
      var val = propNamesIn[pKey];
      if (typeof val === 'string' && val.trim()) {
        propTasks.push({ key: pKey, value: val });
      }
    });

    var total = fields.length + sectionTasks.length + propTasks.length;
    var done = 0;
    onProgress(0, total, '');

    var overwrites = {};
    var unchangedPaths = [];
    var translatedSections = JSON.parse(JSON.stringify(sectionsIn));
    var translatedProps = {};

    for (var i = 0; i < fields.length; i++) {
      if (signal && signal.aborted) throw new Error('ABORTED');
      var f = fields[i];
      var translated = await translateText(f.value, sourceLang, targetLang, service, signal);
      overwrites[f.path] = translated;
      if (translated && f.value && translated.trim() === f.value.trim() && f.value.trim().split(/\s+/).length >= 3) {
        unchangedPaths.push(f.path);
      }
      done++;
      onProgress(done, total, f.path);
      if (i < fields.length - 1) {
        await new Promise(function(r) { setTimeout(r, 110); });
      }
    }

    for (var s = 0; s < sectionTasks.length; s++) {
      if (signal && signal.aborted) throw new Error('ABORTED');
      var st = sectionTasks[s];
      var tTitle = await translateText(st.value, sourceLang, targetLang, service, signal);
      if (translatedSections[st.key]) {
        translatedSections[st.key].title = tTitle;
      }
      done++;
      onProgress(done, total, st.key);
      if (s < sectionTasks.length - 1) {
        await new Promise(function(r) { setTimeout(r, 90); });
      }
    }

    for (var p = 0; p < propTasks.length; p++) {
      if (signal && signal.aborted) throw new Error('ABORTED');
      var pt = propTasks[p];
      var tProp = await translateText(pt.value, sourceLang, targetLang, service, signal);
      translatedProps[pt.key] = tProp;
      done++;
      onProgress(done, total, pt.key);
      if (p < propTasks.length - 1) {
        await new Promise(function(r) { setTimeout(r, 90); });
      }
    }

    return {
      overwrites: overwrites,
      sections: translatedSections,
      propertyNames: translatedProps,
      translatedCount: done,
      unchangedCount: unchangedPaths.length,
      unchangedPaths: unchangedPaths
    };
  }

  return {
    SERVICES: SERVICES,
    getServiceInfo: getServiceInfo,
    isTranslatablePath: isTranslatablePath,
    shouldSkipValue: shouldSkipValue,
    splitIntoChunks: splitIntoChunks,
    deriveItemLabel: deriveItemLabel,
    collectTranslatableFields: collectTranslatableFields,
    inspectTranslatableTree: inspectTranslatableTree,
    translateText: translateText,
    translateCvPayload: translateCvPayload
  };
})();
