/* CTA of the guide (partials/cta-guia.hbs). Ships inside main.min.js.
 *
 * The partial arrives hidden, and only on posts and pages tagged #cta-guia
 * for visitors who are not Ghost members. Here it stays hidden for anyone
 * signed in to the forum (/session/current.json answers 404 to everyone
 * else, as in community-sidebar.js); otherwise it moves after a random
 * paragraph in the first third of the article, shows, and loads the Friendly Captcha widget.
 */
(function () {
    var ORIGIN = (document.documentElement.getAttribute('data-discourse') || '').replace(/\/+$/, '');
    var TIMEOUT = 5000;
    // Never before the 2nd paragraph: the reader has to be into the article first.
    var SKIP = 2;
    var WIDGET = '/assets/js/vendor/friendly-challenge.min.js';
    var CDN = 'https://cdn-blog.criptonautas.co';
    var OK = '/assets/cta-guia-ok.html';
    var SEND_TIMEOUT = 20000;

    var cta = document.querySelector('.cn-cta[hidden]');

    if (!cta) {
        return;
    }

    // Resolves true only for a forum session; any failure counts as none.
    var signedIn = function () {
        if (!ORIGIN || !window.fetch) {
            return Promise.resolve(false);
        }
        var controller = window.AbortController ? new AbortController() : null;
        var timer = controller && setTimeout(function () {
            controller.abort();
        }, TIMEOUT);

        return fetch(ORIGIN + '/session/current.json', {
            credentials: 'include',
            headers: {Accept: 'application/json'},
            signal: controller ? controller.signal : undefined
        }).then(function (response) {
            clearTimeout(timer);
            return response.ok;
        }, function () {
            clearTimeout(timer);
            return false;
        });
    };

    // Direct <p> children of the article only, so never inside a list, table or quote.
    var place = function () {
        var paragraphs = [];
        for (var node = cta.parentNode.firstElementChild; node && node !== cta; node = node.nextElementSibling) {
            if (node.tagName === 'P') {
                paragraphs.push(node);
            }
        }
        // Within the first third: in a long post a later spot is past where most readers stop.
        var spots = paragraphs.slice(SKIP - 1, Math.max(SKIP, Math.ceil(paragraphs.length / 3)));
        if (spots.length) {
            var after = spots[Math.floor(Math.random() * spots.length)];
            after.parentNode.insertBefore(cta, after.nextSibling);
        }
    };

    signedIn().then(function (member) {
        if (member) {
            cta.remove();
            return;
        }
        place();
        cta.hidden = false;

        // The captcha stays hidden while it solves on its own; it shows only
        // when the form is sent before a solution (still solving or failed).
        // The form posts into a hidden iframe, so the reader stays on the
        // article. Keila redirects there to OK (the forms' success_url, same
        // origin) only when the signup worked; on any error it stays on Keila,
        // whose page this one cannot read.
        var form = cta.querySelector('.cn-cta-form');
        var frame = cta.querySelector('.cn-cta-envio');
        var thanks = cta.querySelector('.cn-cta-gracias');
        var failure = cta.querySelector('.cn-cta-error');
        if (form && frame && thanks && failure) {
            var button = form.querySelector('.cn-cta-boton');
            var timer = null;

            var finish = function (ok) {
                clearTimeout(timer);
                timer = null;
                if (ok) {
                    form.hidden = true;
                    failure.hidden = true;
                    thanks.hidden = false;
                    thanks.focus();
                    return;
                }
                failure.hidden = false;
                if (button) {
                    button.disabled = false;
                }
                // Keila already spent the captcha solution: solve a new one.
                var captcha = form.querySelector('.frc-captcha');
                if (captcha && captcha.friendlyChallengeWidget) {
                    captcha.friendlyChallengeWidget.reset();
                }
            };

            form.addEventListener('submit', function (event) {
                var solution = form.querySelector('input[name="frc-captcha-solution"]');
                if (timer || !solution || !solution.value || solution.value.charAt(0) === '.') {
                    event.preventDefault();
                    if (!timer) {
                        cta.classList.add('cn-cta-verificar');
                    }
                    return;
                }
                failure.hidden = true;
                if (button) {
                    button.disabled = true;
                }
                timer = setTimeout(function () {
                    finish(false);
                }, SEND_TIMEOUT);
            });

            frame.addEventListener('load', function () {
                if (!timer) {
                    return;
                }
                var path = '';
                try {
                    path = frame.contentWindow.location.pathname;
                } catch (error) {
                    // Cross-origin: Keila answered with its own page, an error.
                }
                finish(path === OK);
            });
        }

        // A post's HTML card could fake the aside: load only the theme's own copy.
        var src = new URL(cta.getAttribute('data-widget') || '', location.href);
        if ((src.origin !== location.origin && src.origin !== CDN) || src.pathname !== WIDGET) {
            return;
        }
        // Newsletter cards may have loaded it already (signup-form.js).
        if (document.querySelector('script[src="' + src.href + '"]')) {
            return;
        }
        var widget = document.createElement('script');
        widget.src = src.href;
        widget.async = true;
        document.body.appendChild(widget);
    });
})();
