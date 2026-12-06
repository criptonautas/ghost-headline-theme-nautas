/* Tweets as the Redlib card (partials/tweet-card.hbs): Ghost's X embeds (its
 * oEmbed quote, whose widget never loads) and bare tweet URLs alone in their
 * paragraph. Every card links to twitter.com; the date comes from the tweet's
 * id, in the site's language. Descriptive inline links stay ordinary links. */
(function () {
    var template = document.getElementById('cn-tweet-card');
    if (!template) {
        return;
    }

    // Any host: nginx may have rewritten twitter.com/x.com in the page.
    // shortcut: matches any site with /<user>/status/<id> paths, narrow it to known hosts if one misfires.
    var tweet = function (value) {
        try {
            var match = new URL(value).pathname.match(/^\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d+)/);
            return match && {user: match[1], id: match[2]};
        } catch (error) {
            return null;
        }
    };

    // Ids are snowflakes: milliseconds since Twitter's epoch in the high bits.
    // Older ones (before November 2010, far shorter) carry no date.
    var date = function (id) {
        if (id.length < 15) {
            return '';
        }
        try {
            var time = Number(BigInt(id) >> 22n) + 1288834974657;
            return new Date(time).toLocaleDateString(document.documentElement.lang || 'es', {year: 'numeric', month: 'short', day: 'numeric'});
        } catch (error) {
            return '';
        }
    };

    var render = function (post, author, text) {
        var card = template.content.firstElementChild.cloneNode(true);
        card.querySelector('a').href = 'https://twitter.com/' + post.user + '/status/' + post.id;
        card.querySelector('.cn-redlib-card-subreddit').textContent = author || '@' + post.user;
        card.querySelector('.cn-redlib-card-source').textContent = date(post.id);
        var title = card.querySelector('.cn-redlib-card-title');
        title.textContent = text;
        title.hidden = !text;
        return card;
    };

    // Ghost's quote: <p>text</p>&mdash; Name (@user) <a href=".../status/id">date</a>
    document.querySelectorAll('.gh-content blockquote.twitter-tweet').forEach(function (quote) {
        var links = quote.querySelectorAll(':scope > a[href]');
        var post = links.length && tweet(links[links.length - 1].href);
        if (!post) {
            return;
        }
        var text = Array.prototype.map.call(quote.querySelectorAll('p'), function (p) {
            p.querySelectorAll('br').forEach(function (br) {
                br.replaceWith('\n');
            });
            // The photo link says nothing in a card without the photo.
            return p.textContent.replace(/\s*pic\.twitter\.com\/\S+/g, '').trim();
        }).join('\n\n');
        var by = quote.textContent.match(/—\s*(.+?)\s*\(@\w+\)/);
        (quote.closest('.kg-card') || quote).replaceWith(render(post, by ? by[1] + ' @' + post.user : '', text));
    });

    // Only a bare URL alone in its paragraph: no text to show without asking X.
    document.querySelectorAll('.gh-content p > a[href]').forEach(function (link) {
        var text = link.textContent.trim();
        var post = tweet(link.href);
        var shown = tweet(text);
        if (post && shown && post.id === shown.id && link.parentElement.textContent.trim() === text) {
            link.parentElement.replaceWith(render(post, '', ''));
        }
    });
})();
