/* Discourse comments embed: loader, auto-height, light/dark sync.
 *
 * A file rather than inline <script> in partials/comments.hbs: the site's CSP
 * script-src carries sha256 hashes, and per spec a hash makes the browser
 * ignore 'unsafe-inline', so an inline block stops running the moment it is
 * edited. Anything under /assets/ is already allowed - same reason theme.js
 * lives in a file. Ships inside main.min.js via the assets/js/*.js glob.
 *
 * The Discourse half is common/head_tag.html in discourse-horizon-mod-nautas:
 * it pings 'discourse-embed-ready', reports its content height, and applies
 * the {theme} messages sent from here.
 */
(function () {
    // The "Discourse URL" theme setting, on <html> (default.hbs).
    var DISCOURSE_ORIGIN = (document.documentElement.getAttribute('data-discourse') || '').replace(/\/+$/, '');
    var container = document.getElementById('discourse-comments');
    var embedWindow = null;

    // Loader. Only post templates render the container.
    if (DISCOURSE_ORIGIN && container && container.dataset.embedUrl) {
        // Both languages share the Spanish article's topic; slugs may differ, so hreflang names it.
        var embedUrl = (document.querySelector('link[rel="alternate"][hreflang="es"]') || {}).href || container.dataset.embedUrl.replace('//en.criptonautas.co/', '//criptonautas.co/');

        var started = false;
        var start = function () {
            if (started) {
                return;
            }
            started = true;
            window.removeEventListener('scroll', check);
            // Not embed.js: its /embed/comments?full_app redirects to the topic
            // and drops ?tl=, so the English site got the Spanish thread. The
            // topic is found the way reactions.js finds it, then opened in the
            // page's language.
            fetch(DISCOURSE_ORIGIN + '/embed/comments?embed_url=' + encodeURIComponent(embedUrl), {
                credentials: 'omit'
            }).then(function (response) {
                if (!response.ok) {
                    throw new Error(response.status);
                }
                return response.text();
            }).then(function (html) {
                // Parsed, never inserted: scripts in a DOMParser document never run.
                var link = new DOMParser().parseFromString(html, 'text/html').querySelector('a.button[href^="' + DISCOURSE_ORIGIN + '/t/"]');
                // "Continue discussion" points at the last post (/t/slug/id/5): the topic's own URL.
                var href = link && link.getAttribute('href').replace(/^([^?#]+\/t\/[^/?#]+\/\d+)\/\d+$/, '$1');
                // The full /t/slug/id: a bare /t/id redirects and drops embed_mode.
                if (!href || !/^[^?#]+\/t\/[^/?#]+\/\d+$/.test(href)) {
                    throw new Error('no topic yet');
                }
                var frame = document.createElement('iframe');
                frame.src = href + '?embed_mode=true&tl=' + (document.documentElement.lang || 'es').slice(0, 2);
                frame.id = 'discourse-embed-frame';
                frame.width = '100%';
                frame.frameBorder = '0';
                frame.scrolling = 'no';
                // Starting height only - replaced by the first height report, so
                // the whole thread shows without an inner scrollbar.
                frame.style.height = '600px';
                frame.referrerPolicy = 'no-referrer-when-downgrade';
                container.appendChild(frame);
                // Shown anyway if the forum never reports its height.
                setTimeout(function () {
                    container.classList.add('is-ready');
                }, 15000);
            }).catch(function () {
                // No topic for this post: no empty "Member discussion".
                var section = document.getElementById('comments');
                if (section) {
                    section.hidden = true;
                }
            });
        };
        // Once the page itself has loaded, when the browser is idle: the forum
        // app takes seconds to boot, so it is ready before the reader gets
        // there. Scrolling near the comments, or a link to #comments, first.
        var check = function () {
            var root = document.documentElement;
            if (window.scrollY + window.innerHeight >= root.scrollHeight * 0.7 || location.hash === '#comments') {
                start();
            }
        };
        var idle = function () {
            (window.requestIdleCallback || setTimeout)(start, {timeout: 3000});
        };
        if (document.readyState === 'complete') {
            idle();
        } else {
            window.addEventListener('load', idle);
        }
        window.addEventListener('scroll', check, {passive: true});
        window.addEventListener('hashchange', check);
        check();
    }

    function notifyEmbed() {
        // Before the handshake the frame is still about:blank (same origin as
        // us), and posting to it with a foreign target origin throws. So this
        // stays a no-op until the embed has identified itself.
        if (!embedWindow) {
            return;
        }
        embedWindow.postMessage(
            {theme: document.documentElement.getAttribute('data-theme')},
            DISCOURSE_ORIGIN
        );
    }

    // Match by window, so any iframe in the container will do.
    function frameFor(source) {
        var frames = container ? container.getElementsByTagName('iframe') : [];
        for (var i = 0; i < frames.length; i++) {
            if (frames[i].contentWindow === source) {
                return frames[i];
            }
        }
        return null;
    }

    window.addEventListener('message', function (event) {
        if (event.origin !== DISCOURSE_ORIGIN) {
            return;
        }

        if (event.data === 'discourse-embed-ready') {
            // Held for later toggles - the handshake is not repeated.
            embedWindow = event.source;
            notifyEmbed();
            return;
        }

        if (event.data && event.data.type === 'nautas-embed-height') {
            var frame = frameFor(event.source);
            var height = Math.ceil(Number(event.data.height));
            if (frame && height > 0) {
                frame.style.height = height + 'px';
                // The thread is drawn, not the 1px boot frame: out with the loader (screen.css).
                if (height > 100) {
                    container.classList.add('is-ready');
                }
            }
        }
    });

    // Covers the toggle and theme.js's own OS listener, without touching either.
    new MutationObserver(notifyEmbed).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme']
    });
})();
