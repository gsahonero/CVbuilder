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
    _activeInstanceName: true
  };

  // Date keys that should only be translated if they contain alphabetic words (e.g. "Present", "Jan 2020")
  var DATE_KEYS = {
    start: true,
    end: true,
    date: true,
    year: true
  };

  function getServiceInfo(serviceId) {
    return SERVICES[serviceId] || SERVICES.mymemory;
  }

  function shouldSkipValue(key, val, path) {
    if (typeof val !== 'string') return true;
    var trimmed = val.trim();
    if (!trimmed || trimmed.length < 2) return true;

    var lowerKey = String(key || '').toLowerCase();
    if (SKIP_KEYS[lowerKey] || lowerKey.indexOf('_') === 0) return true;

    // Skip individual skill items (e.g. "JavaScript", "Go", "Rust", "Docker") to prevent mangling tech names
    if (path && (path === 'skills' || path.indexOf('skills.') === 0)) {
      return true;
    }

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

    var joined = translatedChunks.join(' ').replace(/\s{2,}/g, ' ').trim();
    _cache[cacheKey] = joined;
    return prefix + joined;
  }

  async function translateText(text, sourceLang, targetLang, serviceId, signal) {
    if (typeof text !== 'string' || !text.trim()) return text;
    serviceId = serviceId || 'mymemory';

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
      // Skip very long paragraphs as secondary labels if we already have a primary label
      if (parts.length > 0 && trimmed.length > 70) continue;
      var firstLine = trimmed.split(/\r?\n/)[0].trim();
      parts.push(firstLine);
      if (parts.length >= 2) break;
    }

    if (!parts.length) return '#' + (index + 1);
    var combined = parts.join(' — ');
    return combined.length > 72 ? (combined.slice(0, 69) + '...') : combined;
  }

  /**
   * Collects all translatable { path, value } entries from a CV data object or subtree.
   */
  function collectTranslatableFields(cvObj, basePath, baseKey) {
    var fields = [];

    function walk(node, path, keyName) {
      if (typeof node === 'string') {
        if (!shouldSkipValue(keyName, node, path)) {
          fields.push({ path: path, value: node });
        }
      } else if (Array.isArray(node)) {
        for (var i = 0; i < node.length; i++) {
          walk(node[i], path ? (path + '.' + i) : String(i), keyName);
        }
      } else if (node && typeof node === 'object') {
        var keys = Object.keys(node);
        for (var k = 0; k < keys.length; k++) {
          var key = keys[k];
          if (SKIP_KEYS[key.toLowerCase()] || key.indexOf('_') === 0) continue;
          walk(node[key], path ? (path + '.' + key) : key, key);
        }
      }
    }

    walk(cvObj, basePath || '', baseKey || '');
    return fields;
  }

  /**
   * Dynamically inspects a CV object and builds a generalized tree of
   * translatable sections and their child elements (array items or object fields).
   * Zero hardcoded section names.
   */
  function inspectTranslatableTree(cvData, sectionsIn, propNamesIn) {
    cvData = cvData || {};
    sectionsIn = sectionsIn || {};
    propNamesIn = propNamesIn || {};

    var tree = [];
    var seenKeys = {};

    // Respect section order if sectionsIn defines it, then append any remaining keys in cvData
    var orderedKeys = Object.keys(sectionsIn).concat(Object.keys(cvData));

    for (var i = 0; i < orderedKeys.length; i++) {
      var secKey = orderedKeys[i];
      if (seenKeys[secKey]) continue;
      seenKeys[secKey] = true;

      var lowerSec = secKey.toLowerCase();
      if (SKIP_KEYS[lowerSec] || secKey.indexOf('_') === 0) continue;

      var secMeta = sectionsIn[secKey];
      if (secMeta && secMeta.include === false) continue;

      var node = cvData[secKey];
      var secTitleVal = (secMeta && typeof secMeta.title === 'string' && secMeta.title.trim())
        ? secMeta.title.trim()
        : '';
      var displayTitle = secTitleVal || formatKeyLabel(secKey);

      var items = [];

      // Custom propertyNames belonging to this section (e.g. "skills.programming")
      var secPropKeys = Object.keys(propNamesIn).filter(function(pk) {
        return (pk === secKey || pk.indexOf(secKey + '.') === 0)
          && typeof propNamesIn[pk] === 'string'
          && propNamesIn[pk].trim().length > 0;
      });

      if (Array.isArray(node)) {
        for (var idx = 0; idx < node.length; idx++) {
          var elItem = node[idx];
          if (elItem && typeof elItem === 'object' && elItem.selected === false) continue;
          var itemPath = secKey + '.' + idx;
          var itemFields = collectTranslatableFields(elItem, itemPath, secKey);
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
          var subFields = collectTranslatableFields(node[subKey], subPath, subKey);
          if (subFields.length > 0) {
            var previewVal = typeof node[subKey] === 'string' ? node[subKey].trim().split(/\r?\n/)[0] : '';
            var shortPrev = previewVal.length > 48 ? (previewVal.slice(0, 45) + '...') : previewVal;
            items.push({
              id: subPath,
              kind: 'field',
              label: formatKeyLabel(subKey) + (shortPrev ? ': ' + shortPrev : ''),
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

      // Include custom propertyNames as sub-items if present
      for (var p = 0; p < secPropKeys.length; p++) {
        var pKey = secPropKeys[p];
        items.push({
          id: '__prop__:' + pKey,
          kind: 'prop',
          propKey: pKey,
          label: formatKeyLabel(pKey.split('.').pop()) + ': ' + propNamesIn[pKey],
          fields: []
        });
      }

      var totalFieldCount = items.reduce(function(sum, it) {
        return sum + (it.kind === 'prop' ? 1 : it.fields.length);
      }, 0) + (secTitleVal ? 1 : 0);

      if (totalFieldCount > 0) {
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
    var sourceLang = options.sourceLang || (options.targetLang === 'es' ? 'en' : 'es');
    var targetLang = options.targetLang || 'es';
    var service = options.service || 'mymemory';
    var onProgress = typeof options.onProgress === 'function' ? options.onProgress : function() {};
    var signal = options.signal;

    var fields = collectTranslatableFields(cvData).filter(function(f) {
      return !isPathExcluded(f.path, excludedPaths);
    });

    // Collect section titles to translate
    var sectionTasks = [];
    Object.keys(sectionsIn).forEach(function(secKey) {
      if (excludedSectionTitles && excludedSectionTitles[secKey]) return;
      var sec = sectionsIn[secKey];
      if (sec && sec.include === false) return;
      if (sec && typeof sec.title === 'string' && sec.title.trim()) {
        sectionTasks.push({ key: secKey, value: sec.title });
      }
    });

    // Collect custom property names (e.g. skill group labels) to translate
    var propTasks = [];
    Object.keys(propNamesIn).forEach(function(pKey) {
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
    var translatedSections = JSON.parse(JSON.stringify(sectionsIn));
    var translatedProps = JSON.parse(JSON.stringify(propNamesIn));

    for (var i = 0; i < fields.length; i++) {
      if (signal && signal.aborted) throw new Error('ABORTED');
      var f = fields[i];
      var translated = await translateText(f.value, sourceLang, targetLang, service, signal);
      overwrites[f.path] = translated;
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
      translatedCount: done
    };
  }

  return {
    SERVICES: SERVICES,
    getServiceInfo: getServiceInfo,
    shouldSkipValue: shouldSkipValue,
    splitIntoChunks: splitIntoChunks,
    deriveItemLabel: deriveItemLabel,
    collectTranslatableFields: collectTranslatableFields,
    inspectTranslatableTree: inspectTranslatableTree,
    translateText: translateText,
    translateCvPayload: translateCvPayload
  };
})();
