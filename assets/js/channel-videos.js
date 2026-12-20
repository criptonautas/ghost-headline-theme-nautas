/* A channel's videos (partials/channel-videos.hbs, tag pages). Ships inside
 * main.min.js; does nothing without the .gh-channel-videos shell.
 *
 * The PeerTube category whose name is the tag's slug (bienestar, taboo...),
 * or every category on /blog,
 * gives six of the instance's own videos at random, a row of cards; play
 * loads the player in the card, and the one playing before gets its card
 * back. As on /videos
 * (peertube-videos.js), nothing from the instance goes in through innerHTML
 * and the player only loads on play.
 */
(function () {
    var section = document.querySelector('.gh-channel-videos');

    if (!section || !window.fetch || !window.Promise) {
        return;
    }

    var origin;
    try {
        origin = new URL(String(section.getAttribute('data-source') || '').split('|')[0].trim()).origin;
    } catch (e) {
        return;
    }

    var slug = (section.getAttribute('data-category') || '').toLowerCase();
    var labelPlay = section.getAttribute('data-label-play') || 'Play';
    var list = section.querySelector('.gh-channel-videos-list');
    var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    var get = function (path) {
        return fetch(origin + path, {credentials: 'omit', headers: {Accept: 'application/json'}}).then(function (response) {
            return response.ok ? response.json() : Promise.reject(new Error(response.status));
        });
    };

    var el = function (tag, className, text) {
        var node = document.createElement(tag);
        if (className) {
            node.className = className;
        }
        if (text) {
            node.textContent = text;
        }
        return node;
    };

    // Instance paths only ("/lazy-static/..."), rebuilt on its origin.
    var path = function (value) {
        return typeof value === 'string' && /^\/[\w./-]+$/.test(value) ? origin + value : null;
    };

    var duration = function (seconds) {
        var h = Math.floor(seconds / 3600);
        var m = Math.floor(seconds % 3600 / 60);
        var s = seconds % 60;
        var pad = function (n) {
            return (n < 10 ? '0' : '') + n;
        };
        return (h ? h + ':' + pad(m) : m) + ':' + pad(s);
    };

    var ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" focusable="false"><path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z"/></svg>';

    var picture = function (src) {
        var img = el('img');
        if (src) {
            img.src = src;
        }
        img.alt = '';
        img.width = 560;
        img.height = 315;
        img.decoding = 'async';
        img.loading = 'lazy';
        return img;
    };

    var badge = function (video) {
        var seconds = Math.max(0, parseInt(video.duration, 10) || 0);
        var node = seconds ? el('span', 'gh-video-badge', duration(seconds)) : null;
        if (node) {
            node.setAttribute('aria-hidden', 'true');
        }
        return node;
    };

    var play = function (video, media) {
        var frame = document.createElement('iframe');
        // Same player settings as /videos: no peer-to-peer, no extra chrome.
        frame.src = origin + '/videos/embed/' + video.uuid + '?autoplay=1&p2p=0&warningTitle=0&peertubeLink=0&subtitle=' + (document.documentElement.lang || 'es').slice(0, 2);
        frame.title = video.name;
        frame.allow = 'autoplay; fullscreen; picture-in-picture';
        frame.setAttribute('allowfullscreen', '');
        frame.setAttribute('sandbox', 'allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox');
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        // A frame that can scroll holds on to the wheel: the page scrolls on over it.
        frame.setAttribute('scrolling', 'no');
        media.textContent = '';
        media.appendChild(frame);
        frame.focus();
    };

    var playIcon = function () {
        var icon = el('span', 'gh-video-icon');
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = ICON;
        return icon;
    };

    // One card: the framed picture, its duration and title. A click plays it
    // above the row, the whole width, its card out of the row meanwhile; the
    // one before gets its card back.
    var playing = null;
    var stage = null;
    var card = function (video) {
        var item = el('li', 'gh-channel-videos-item');
        var button = el('button', 'gh-channel-videos-pick');
        button.type = 'button';
        button.setAttribute('aria-label', labelPlay + ': ' + video.name);
        var thumb = el('span', 'gh-channel-videos-thumb');
        thumb.appendChild(picture(path(video.previewPath) || path(video.thumbnailPath)));
        thumb.appendChild(playIcon());
        var time = badge(video);
        if (time) {
            thumb.appendChild(time);
        }
        thumb.appendChild(el('span', 'gh-channel-videos-name', video.name));
        button.appendChild(thumb);
        item.appendChild(button);
        button.addEventListener('click', function () {
            if (playing) {
                playing.hidden = false;
            }
            if (!stage) {
                stage = el('div', 'gh-channel-videos-stage');
                list.parentNode.insertBefore(stage, list);
            }
            var media = el('div', 'gh-video-media');
            stage.replaceChildren(media, el('h3', 'gh-channel-videos-caption', video.name));
            item.hidden = true;
            playing = item;
            play(video, media);
        });
        return item;
    };

    // The cards replace the placeholders with the site's entrance, one after another.
    var render = function (videos) {
        list.textContent = '';
        videos.forEach(function (video, i) {
            var item = card(video);
            item.classList.add('gh-in');
            item.style.setProperty('--gh-in-delay', i * 40 + 'ms');
            list.appendChild(item);
        });
        section.hidden = false;
    };

    // /blog draws from every category, so there are videos: the block holds
    // its place with three placeholder cards (videos.css) from the start. A
    // tag may have none, so its block stays hidden until they come.
    if (!slug) {
        for (var p = 0; p < 3; p++) {
            var placeholder = el('li', 'gh-channel-videos-item gh-video-placeholder');
            placeholder.setAttribute('aria-hidden', 'true');
            list.appendChild(placeholder);
        }
        section.hidden = false;
    }

    // No category (/blog): from all. No random sort in the API: six drawn
    // from the newest 100 (its maximum page), as /videos does.
    var NEWEST = '&count=100&sort=-publishedAt&isLocal=true&nsfw=false&skipCount=true';
    var SHOWN = 6;
    (slug ? get('/api/v1/videos/categories') : Promise.resolve(null)).then(function (categories) {
        if (!slug) {
            return get('/api/v1/videos?' + NEWEST.slice(1));
        }
        var id = Object.keys(categories || {}).filter(function (key) {
            return /^\d+$/.test(key) && String(categories[key]).toLowerCase() === slug;
        })[0];
        if (!id) {
            return Promise.reject(new Error('no category'));
        }
        return get('/api/v1/videos?categoryOneOf=' + id + NEWEST);
    }).then(function (body) {
        var videos = (body && Array.isArray(body.data) ? body.data : []).filter(function (video) {
            return video && UUID.test(video.uuid || '') && video.name;
        });
        for (var i = videos.length - 1; i > 0; i--) {
            var j = Math.floor(Math.random() * (i + 1));
            var swap = videos[i];
            videos[i] = videos[j];
            videos[j] = swap;
        }
        videos = videos.slice(0, SHOWN);
        if (videos.length) {
            render(videos);
        } else {
            section.hidden = true;
        }
    }, function () {
        section.hidden = true;
    });
})();
