/* Cyberelax Smart App Link Router & Campaign Attribution Engine
 * Dual export: window.CyberelaxSmartLink (browser) & module.exports (Node CommonJS).
 * Zero cookies, zero analytics SDKs, zero third-party network calls.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.CyberelaxSmartLink = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STORE_CONFIG = {
    siteBaseUrl: 'https://ggaier.github.io/cyberelax-site',
    appleAppId: '6848188758',
    googlePlayPackage: 'com.ggaier.cyberelax',
    iosLive: false,
    androidLive: false,
    iosProviderToken: '',
    testflightUrl: '',
    playTestingUrl: 'https://play.google.com/apps/testing/com.ggaier.cyberelax',
    contactEmail: 'jwenbo52@gmail.com',
  };

  var CHANNEL_PRESETS = {
    xhs: { utm_source: 'xiaohongshu', utm_medium: 'social', label_zh: '小红书', label_en: 'Xiaohongshu' },
    bili: { utm_source: 'bilibili', utm_medium: 'video', label_zh: 'B 站', label_en: 'Bilibili' },
    bililive: { utm_source: 'bilibili', utm_medium: 'livestream', label_zh: 'B 站直播', label_en: 'Bilibili Live' },
    bilivod: { utm_source: 'bilibili', utm_medium: 'long_video', label_zh: 'B 站长视频', label_en: 'Bilibili Long Video' },
    dy: { utm_source: 'douyin', utm_medium: 'short_video', label_zh: '抖音', label_en: 'Douyin' },
    wx: { utm_source: 'wechat', utm_medium: 'social', label_zh: '微信生态', label_en: 'WeChat' },
    v2ex: { utm_source: 'v2ex', utm_medium: 'community', label_zh: 'V2EX', label_en: 'V2EX' },
    coolapk: { utm_source: 'coolapk', utm_medium: 'community', label_zh: '酷安', label_en: 'Coolapk' },
    jike: { utm_source: 'jike', utm_medium: 'community', label_zh: '即刻', label_en: 'Jike' },
    sspai: { utm_source: 'sspai', utm_medium: 'editorial', label_zh: '少数派', label_en: 'Sspai' },
    appinn: { utm_source: 'appinn', utm_medium: 'editorial', label_zh: '小众软件', label_en: 'Appinn' },
    zhihu: { utm_source: 'zhihu', utm_medium: 'qa', label_zh: '知乎', label_en: 'Zhihu' },
    x: { utm_source: 'x', utm_medium: 'social', label_zh: 'X (Twitter)', label_en: 'X (Twitter)' },
    yt: { utm_source: 'youtube', utm_medium: 'video', label_zh: 'YouTube', label_en: 'YouTube' },
    ytlive: { utm_source: 'youtube', utm_medium: 'livestream', label_zh: 'YouTube 直播', label_en: 'YouTube Live' },
    ytvod: { utm_source: 'youtube', utm_medium: 'long_video', label_zh: 'YouTube 长片', label_en: 'YouTube Long Video' },
    yts: { utm_source: 'youtube', utm_medium: 'shorts', label_zh: 'YouTube Shorts', label_en: 'YouTube Shorts' },
    tt: { utm_source: 'tiktok', utm_medium: 'short_video', label_zh: 'TikTok', label_en: 'TikTok' },
    ig: { utm_source: 'instagram', utm_medium: 'reels', label_zh: 'Instagram', label_en: 'Instagram' },
    rd: { utm_source: 'reddit', utm_medium: 'community', label_zh: 'Reddit', label_en: 'Reddit' },
    hn: { utm_source: 'hackernews', utm_medium: 'community', label_zh: 'Hacker News', label_en: 'Hacker News' },
    ph: { utm_source: 'producthunt', utm_medium: 'launch', label_zh: 'Product Hunt', label_en: 'Product Hunt' },
    ih: { utm_source: 'indiehackers', utm_medium: 'community', label_zh: 'Indie Hackers', label_en: 'Indie Hackers' },
    alt: { utm_source: 'alternativeto', utm_medium: 'directory', label_zh: 'AlternativeTo', label_en: 'AlternativeTo' },
    web: { utm_source: 'website', utm_medium: 'landing', label_zh: '产品主页', label_en: 'Official Website' },
  };

  function detectClient(userAgent, maxTouchPoints) {
    var ua = String(userAgent || '');
    var touchPoints = Number(maxTouchPoints || 0);

    var inAppBrowser = null;
    if (/MicroMessenger/i.test(ua)) {
      inAppBrowser = 'wechat';
    } else if (/xiaohongshu|xhs/i.test(ua)) {
      inAppBrowser = 'xiaohongshu';
    } else if (/aweme|bytedancewebview|musical_ly|ttwebview/i.test(ua)) {
      inAppBrowser = 'douyin';
    } else if (/BiliApp|bilibili/i.test(ua)) {
      inAppBrowser = 'bilibili';
    } else if (/Weibo/i.test(ua)) {
      inAppBrowser = 'weibo';
    } else if (/\bQQ\//i.test(ua)) {
      inAppBrowser = 'qq';
    }

    var platform = 'desktop';
    if (/Android/i.test(ua)) {
      platform = 'android';
    } else if (/iPhone|iPad|iPod/i.test(ua)) {
      platform = 'ios';
    } else if (/Macintosh|MacIntel/i.test(ua) && touchPoints > 1) {
      platform = 'ios';
    }

    return {
      platform: platform,
      inAppBrowser: inAppBrowser,
    };
  }

  function cleanParam(val) {
    return String(val == null ? '' : val).trim();
  }

  function parseAttribution(searchString) {
    var raw = String(searchString || '').replace(/^\?/, '');
    var params = new URLSearchParams(raw);

    var src = cleanParam(params.get('src')).toLowerCase();
    var preset = Object.prototype.hasOwnProperty.call(CHANNEL_PRESETS, src)
      ? CHANNEL_PRESETS[src]
      : null;

    var explicitSource = cleanParam(params.get('utm_source'));
    var explicitMedium = cleanParam(params.get('utm_medium'));
    var utm_source = explicitSource || (preset ? preset.utm_source : (src || 'direct'));
    var utm_medium = explicitMedium || (preset ? preset.utm_medium : (src ? 'referral' : 'organic'));
    var utm_campaign = cleanParam(params.get('utm_campaign') || params.get('c'));
    var utm_content = cleanParam(params.get('utm_content'));
    var utm_term = cleanParam(params.get('utm_term'));

    var platformRaw = cleanParam(params.get('platform')).toLowerCase();
    var platformOverride =
      platformRaw === 'ios' || platformRaw === 'android' || platformRaw === 'web'
        ? platformRaw
        : null;

    var langRaw = cleanParam(params.get('lang')).toLowerCase();
    var lang = langRaw === 'zh' || langRaw === 'en' ? langRaw : null;

    var autoRaw = cleanParam(params.get('auto')).toLowerCase();
    var auto = !(autoRaw === '0' || autoRaw === 'false' || autoRaw === 'no');

    return {
      src: src,
      utm_source: utm_source,
      utm_medium: utm_medium,
      utm_campaign: utm_campaign,
      utm_content: utm_content,
      utm_term: utm_term,
      platformOverride: platformOverride,
      lang: lang,
      auto: auto,
    };
  }

  function sanitizeAppleCt(value) {
    var raw = String(value == null ? '' : value).trim();
    var cleaned = raw.replace(/[^a-zA-Z0-9_-]+/g, '');
    if (cleaned.length > 40) {
      cleaned = cleaned.slice(0, 40);
    }
    return cleaned || 'organic';
  }

  function buildStoreUrls(attribution, config) {
    var cfg = Object.assign({}, STORE_CONFIG, config || {});
    var attr = attribution || parseAttribution('');

    var ctParts = [];
    if (attr.src) {
      ctParts.push(attr.src);
    } else if (attr.utm_source) {
      ctParts.push(attr.utm_source);
    }
    if (attr.utm_campaign) ctParts.push(attr.utm_campaign);
    if (attr.utm_content) ctParts.push(attr.utm_content);
    var appleCt = sanitizeAppleCt(ctParts.join('_'));

    var iosUrl =
      'https://apps.apple.com/app/id' +
      encodeURIComponent(cfg.appleAppId) +
      '?mt=8&ct=' +
      encodeURIComponent(appleCt);
    var providerToken = cleanParam(cfg.iosProviderToken);
    if (providerToken) {
      iosUrl += '&pt=' + encodeURIComponent(providerToken);
    }

    var refPairs = [
      ['utm_source', attr.utm_source || 'direct'],
      ['utm_medium', attr.utm_medium || 'organic'],
    ];
    if (attr.utm_campaign) refPairs.push(['utm_campaign', attr.utm_campaign]);
    if (attr.utm_content) refPairs.push(['utm_content', attr.utm_content]);
    if (attr.utm_term) refPairs.push(['utm_term', attr.utm_term]);

    var androidReferrer = refPairs
      .map(function (pair) {
        return encodeURIComponent(pair[0]) + '=' + encodeURIComponent(pair[1]);
      })
      .join('&');

    var androidUrl =
      'https://play.google.com/store/apps/details?id=' +
      encodeURIComponent(cfg.googlePlayPackage) +
      '&referrer=' +
      encodeURIComponent(androidReferrer);

    var shareBase = cleanParam(cfg.siteBaseUrl).replace(/\/+$/, '') + '/get/';
    var shareParams = new URLSearchParams();
    if (attr.src) {
      shareParams.set('src', attr.src);
      var preset = Object.prototype.hasOwnProperty.call(CHANNEL_PRESETS, attr.src)
        ? CHANNEL_PRESETS[attr.src]
        : null;
      if (!preset || attr.utm_source !== preset.utm_source) {
        shareParams.set('utm_source', attr.utm_source);
      }
      if (!preset || attr.utm_medium !== preset.utm_medium) {
        shareParams.set('utm_medium', attr.utm_medium);
      }
    } else {
      if (attr.utm_source && attr.utm_source !== 'direct') {
        shareParams.set('utm_source', attr.utm_source);
      }
      if (attr.utm_medium && attr.utm_medium !== 'organic') {
        shareParams.set('utm_medium', attr.utm_medium);
      }
    }
    if (attr.utm_campaign) shareParams.set('utm_campaign', attr.utm_campaign);
    if (attr.utm_content) shareParams.set('utm_content', attr.utm_content);
    if (attr.utm_term) shareParams.set('utm_term', attr.utm_term);
    if (attr.lang) shareParams.set('lang', attr.lang);
    var qs = shareParams.toString();
    var shareUrl = qs ? shareBase + '?' + qs : shareBase;

    return {
      iosUrl: iosUrl,
      androidUrl: androidUrl,
      playTestingUrl: cleanParam(cfg.playTestingUrl),
      testflightUrl: cleanParam(cfg.testflightUrl),
      shareUrl: shareUrl,
      appleCt: appleCt,
      androidReferrer: androidReferrer,
    };
  }

  function resolveRoute(options) {
    var opts = options || {};
    var cfg = Object.assign({}, STORE_CONFIG, opts.config || {});
    var attribution = parseAttribution(opts.search);
    var client = detectClient(opts.userAgent, opts.maxTouchPoints);
    var urls = buildStoreUrls(attribution, cfg);
    var targetPlatform = attribution.platformOverride || client.platform;

    var action = 'desktop';
    var redirectUrl = null;

    if (targetPlatform === 'desktop' || targetPlatform === 'web') {
      action = 'desktop';
      redirectUrl = null;
    } else if (client.inAppBrowser) {
      action = 'webview_guide';
      redirectUrl = null;
    } else if (targetPlatform === 'ios') {
      if (cfg.iosLive && attribution.auto) {
        action = 'redirect';
        redirectUrl = urls.iosUrl;
      } else if (!cfg.iosLive && urls.testflightUrl && attribution.auto) {
        action = 'redirect';
        redirectUrl = urls.testflightUrl;
      } else {
        action = 'prelaunch';
        redirectUrl = null;
      }
    } else if (targetPlatform === 'android') {
      if (cfg.androidLive && attribution.auto) {
        action = 'redirect';
        redirectUrl = urls.androidUrl;
      } else {
        action = 'prelaunch';
        redirectUrl = null;
      }
    }

    return {
      targetPlatform: targetPlatform,
      inAppBrowser: client.inAppBrowser,
      action: action,
      redirectUrl: redirectUrl,
      urls: urls,
      attribution: attribution,
    };
  }

  return {
    STORE_CONFIG: STORE_CONFIG,
    CHANNEL_PRESETS: CHANNEL_PRESETS,
    detectClient: detectClient,
    parseAttribution: parseAttribution,
    sanitizeAppleCt: sanitizeAppleCt,
    buildStoreUrls: buildStoreUrls,
    resolveRoute: resolveRoute,
  };
});
