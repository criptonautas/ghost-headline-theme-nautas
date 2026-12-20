/* CTA of the guide (partials/cta-guia.hbs). Ships inside main.min.js.
 *
 * The partial arrives hidden, and only on posts and pages tagged #cta-guia
 * for visitors who are not Ghost members. Here it stays hidden for anyone
 * signed in to the forum (/session/current.json answers 404 to everyone
 * else, as in community-sidebar.js); otherwise it moves after a random
 * paragraph of the article, shows, and loads the Friendly Captcha widget.
 */
(function () {
    var ORIGIN = (document.documentElement.getAttribute('data-discourse') || '').replace(/\/+$/, '');
    var TIMEOUT = 5000;
    // Never before the 2nd paragraph: the reader has to be into the article first.
    var SKIP = 2;
    var WIDGET = '/assets/js/vendor/friendly-challenge.min.js';
    var CDN = 'https://cdn-blog.criptonautas.co';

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
        var spots = [];
        var count = 0;
        for (var node = cta.parentNode.firstElementChild; node && node !== cta; node = node.nextElementSibling) {
            if (node.tagName === 'P' && ++count >= SKIP) {
                spots.push(node);
            }
        }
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
        var form = cta.querySelector('.cn-cta-form');
        if (form) {
            form.addEventListener('submit', function (event) {
                var solution = form.querySelector('input[name="frc-captcha-solution"]');
                if (!solution || !solution.value || solution.value.charAt(0) === '.') {
                    event.preventDefault();
                    cta.classList.add('cn-cta-verificar');
                    return;
                }
                sent = true;
                var button = form.querySelector('.cn-cta-boton');
                if (button) {
                    button.disabled = true;
                }
            });

            // The form posts into a hidden iframe, so the reader stays on the
            // article; Keila's answer there swaps the form for the notice.
            var sent = false;
            var frame = cta.querySelector('.cn-cta-envio');
            var thanks = cta.querySelector('.cn-cta-gracias');
            if (frame && thanks) {
                frame.addEventListener('load', function () {
                    if (!sent) {
                        return;
                    }
                    form.hidden = true;
                    thanks.hidden = false;
                    thanks.focus();
                });
            }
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
