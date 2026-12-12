/* The editor's signup cards, sent to Keila instead of Ghost. Ships inside
 * main.min.js.
 *
 * Ghost renders a signup card hidden and leaves showing it, and sending its
 * form, to Portal, which this theme does not load ({{ghost_head
 * exclude="portal"}}). With the "newsletter_form" setting (a Keila form's
 * address, https://.../forms/nfrm_...) the card shows and its e-mail goes
 * there as contact[email], the field Keila's own embed form uses. The answer
 * cannot be read across sites (no-cors), so a request that reaches Keila
 * counts as done; only a network failure shows the error. Each card gets
 * the Friendly Captcha widget, as the guide's CTA does (partials/cta-guia.hbs),
 * and sends its solution, so the Keila form can keep its captcha on.
 */
(function () {
    var root = document.documentElement;
    var action = root.getAttribute('data-newsletter-form') || '';

    if (!/^https:\/\/[^\s"'<>]+$/.test(action) || !window.fetch) {
        return;
    }

    var WIDGET = '/assets/js/vendor/friendly-challenge.min.js';
    var CDN = 'https://cdn-blog.criptonautas.co';
    var cards = 0;

    document.querySelectorAll('.kg-signup-card').forEach(function (card) {
        var form = card.querySelector('.kg-signup-card-form');
        var input = form && form.querySelector('input[type="email"]');
        if (!input) {
            return;
        }
        // Ours now: nothing of Ghost's should pick this form up.
        form.removeAttribute('data-members-form');
        // The editor's card always says jamie@example.com.
        input.placeholder = root.getAttribute('data-newsletter-placeholder') || input.placeholder;
        card.style.display = '';

        var captcha = document.createElement('div');
        captcha.className = 'frc-captcha';
        captcha.setAttribute('data-sitekey', root.getAttribute('data-newsletter-captcha') || '');
        captcha.setAttribute('data-lang', root.getAttribute('data-newsletter-lang') || 'es');
        // Solves while the reader reads, not once they reach the form.
        captcha.setAttribute('data-start', 'auto');
        form.appendChild(captcha);
        cards++;

        form.addEventListener('submit', function (event) {
            event.preventDefault();
            if (form.classList.contains('loading')) {
                return;
            }
            form.classList.remove('success', 'error');
            form.classList.add('loading');

            var error = form.querySelector('.kg-signup-card-error');
            // Unsolved, the field is missing or holds a placeholder starting with '.'.
            var solution = form.querySelector('[name="frc-captcha-solution"]');
            if (!solution || !solution.value || solution.value.charAt(0) === '.') {
                if (error) {
                    error.textContent = root.getAttribute('data-newsletter-wait') || '';
                }
                form.classList.remove('loading');
                form.classList.add('error');
                return;
            }

            var body = new URLSearchParams();
            body.set('contact[email]', input.value.trim());
            body.set('frc-captcha-solution', solution.value);

            fetch(action, {method: 'POST', mode: 'no-cors', credentials: 'omit', body: body})
                .then(function () {
                    form.classList.add('success');
                }, function () {
                    if (error) {
                        error.textContent = root.getAttribute('data-newsletter-error') || '';
                    }
                    form.classList.add('error');
                })
                .then(function () {
                    form.classList.remove('loading');
                });
        });
    });

    // The theme's own copy only, once per page (the guide's CTA may load it too).
    var src = new URL(root.getAttribute('data-newsletter-widget') || '', location.href);
    if (!cards || (src.origin !== location.origin && src.origin !== CDN) || src.pathname !== WIDGET ||
        document.querySelector('script[src="' + src.href + '"]')) {
        return;
    }
    var widget = document.createElement('script');
    widget.src = src.href;
    widget.async = true;
    document.body.appendChild(widget);
})();
