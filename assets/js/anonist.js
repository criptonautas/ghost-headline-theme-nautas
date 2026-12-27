/* Questions to anonist (partials/anonist.hbs), answered by the n8n workflow
 * blog-anonist-answer: {question, history, lang, website} in, {answer, links}
 * out. The conversation lives only in this browser. Answers are set as text,
 * never as HTML.
 */
(function () {
    var root = document.querySelector('.cn-anonist');
    if (!root || !window.fetch) {
        return;
    }
    var STORE = 'cn-anonist';
    var TIMEOUT = 60000;
    var body = root.querySelector('.cn-anonist-body');
    var log = root.querySelector('.cn-anonist-log');
    var form = root.querySelector('.cn-anonist-form');
    var fresh = root.querySelector('.cn-anonist-new');
    var input = form.elements.question;
    var send = form.querySelector('button');
    var placeholder = input.placeholder;
    var forum = document.documentElement.getAttribute('data-discourse') || '';
    var chat = [];
    // Grows with each new conversation: an answer still on its way to an old one is dropped.
    var round = 0;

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

    // Storage can throw (private mode, blocked site data): the chat then lasts as long as the page.
    var save = function () {
        try {
            window.localStorage.setItem(STORE, JSON.stringify(chat));
        } catch (e) {}
    };

    var link = function (item) {
        var url;
        try {
            url = new URL(item.url);
        } catch (e) {
            return null;
        }
        if (url.protocol !== 'https:') {
            return null;
        }
        // The site's marker for links that leave it, on the last word as external-links.js does.
        var title = String(item.title);
        var cut = title.lastIndexOf(' ') + 1;
        var a = el('a', 'cn-anonist-link is-external', title.slice(0, cut));
        a.appendChild(el('span', 'gh-ext', title.slice(cut)));
        a.href = url.href;
        a.target = '_blank';
        a.rel = 'noopener';
        a.appendChild(el('span', 'cn-anonist-from', root.dataset.community));
        var topic = url.pathname.match(/^\/t\/(?:[^/]+\/)?(\d+)/);
        a.addEventListener('click', function (event) {
            if (!topic || !window.NautasOpenTopic || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                return;
            }
            event.preventDefault();
            window.NautasOpenTopic({id: topic[1], title: item.title, url: url.href});
        });
        return a;
    };

    var fill = function (box, entry) {
        var nodes = entry.answer.split('\n\n').map(function (text) {
            return el('p', null, text);
        });
        var links = el('div', 'cn-anonist-links');
        links.append.apply(links, entry.links.map(link).filter(Boolean));
        box.replaceChildren.apply(box, nodes.concat(links));
    };

    // The question at the top, its answer under it.
    var show = function (item) {
        body.scrollTop = item.offsetTop;
    };

    var add = function (question) {
        root.classList.add('is-chat');
        fresh.hidden = false;
        input.placeholder = root.dataset.more;
        var item = el('article');
        item.appendChild(el('h2', 'cn-anonist-question', question));
        var box = item.appendChild(el('div', 'cn-anonist-answer'));
        log.appendChild(item);
        show(item);
        return box;
    };

    var ask = function (question, box) {
        var mine = round;
        var history = [];
        chat.slice(-3).forEach(function (entry) {
            history.push({role: 'user', text: entry.question}, {role: 'assistant', text: entry.answer});
        });
        send.disabled = true;
        box.replaceChildren(el('p', 'cn-anonist-wait', root.dataset.wait));

        var controller = new AbortController();
        var timer = setTimeout(function () {
            controller.abort();
        }, TIMEOUT);
        fetch(root.dataset.webhook, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                question: question,
                history: history,
                lang: /^en/i.test(document.documentElement.lang) ? 'en' : 'es',
                website: form.elements.website.value
            }),
            signal: controller.signal
        }).then(function (response) {
            if (!response.ok) {
                throw new Error(response.status);
            }
            return response.json();
        }).then(function (body) {
            if (mine !== round) {
                return;
            }
            var entry = {question: question, answer: String(body.answer), links: body.links || []};
            fill(box, entry);
            chat.push(entry);
            save();
            show(box.parentNode);
        }).catch(function (error) {
            if (mine !== round) {
                return;
            }
            var limit = error.message === '429';
            var notice = el('p', null, limit ? root.dataset.limit : root.dataset.error);
            var next = el(limit ? 'a' : 'button', 'cn-anonist-next', limit ? root.dataset.community : root.dataset.retry);
            if (limit) {
                next.href = forum;
            } else {
                next.type = 'button';
                next.addEventListener('click', function () {
                    if (!send.disabled) {
                        ask(question, box);
                    }
                });
            }
            box.replaceChildren(notice, next);
        }).then(function () {
            clearTimeout(timer);
            if (mine === round) {
                send.disabled = false;
            }
        });
    };

    var start = function (question) {
        if (!question || send.disabled) {
            return;
        }
        var box = add(question);
        input.value = '';
        ask(question, box);
    };

    form.addEventListener('submit', function (event) {
        event.preventDefault();
        start(input.value.trim());
    });
    root.querySelectorAll('.cn-anonist-topics button').forEach(function (button) {
        button.addEventListener('click', function () {
            start(button.textContent);
        });
    });
    fresh.addEventListener('click', function () {
        round += 1;
        var story = root.querySelector('dialog[open]');
        if (story) {
            story.close();
        }
        chat = [];
        save();
        log.replaceChildren();
        root.classList.remove('is-chat');
        fresh.hidden = true;
        send.disabled = false;
        input.placeholder = placeholder;
        input.focus();
    });

    // A story open beside the talk is not a modal: Escape is ours to handle.
    root.addEventListener('keydown', function (event) {
        var story = root.querySelector('dialog[open]');
        if (event.key === 'Escape' && story) {
            story.close();
        }
    });

    try {
        chat = JSON.parse(window.localStorage.getItem(STORE)) || [];
        chat.forEach(function (entry) {
            var box = add(entry.question);
            fill(box, entry);
            show(box.parentNode);
        });
    } catch (e) {
        chat = [];
    }
    send.disabled = false;
})();
