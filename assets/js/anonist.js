/* Questions to anonist (partials/anonist.hbs), answered by the n8n workflow
 * blog-anonist-answer: {question, history, lang, website} in,
 * {answer, links, next} out. The conversations live only in this browser.
 * Answers are set as text, never as HTML.
 */
(function () {
    var root = document.querySelector('.cn-anonist');
    if (!root || !window.fetch) {
        return;
    }
    var STORE = 'cn-anonist';
    var TIMEOUT = 60000;
    var KEPT = 10;
    // An invitation to join, not a lock: nginx holds the real limit.
    var DAILY = 5;
    var body = root.querySelector('.cn-anonist-body');
    var log = root.querySelector('.cn-anonist-log');
    var form = root.querySelector('.cn-anonist-form');
    var fresh = root.querySelector('.cn-anonist-new');
    var input = form.elements.question;
    var send = form.querySelector('button');
    var placeholder = input.placeholder;
    var forum = document.documentElement.getAttribute('data-discourse') || '';
    var past = root.querySelector('.cn-anonist-past');
    var done = root.querySelector('.cn-anonist-done');
    var note = root.querySelector('.cn-anonist-note');
    var noteText = note.textContent;
    // chats: latest first. open: the first one is on screen. asked: questions answered on that day.
    var store = {chats: [], open: false, day: '', asked: 0};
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
            window.localStorage.setItem(STORE, JSON.stringify(store));
        } catch (e) {}
    };

    var left = function () {
        return store.day === new Date().toDateString() ? Math.max(0, DAILY - store.asked) : DAILY;
    };

    // What is left today: the note says so near the end, then the field gives way to the community.
    var count = function () {
        var n = left();
        note.textContent = root.getAttribute('data-left-' + n) || noteText;
        form.hidden = !n;
        done.hidden = !!n;
        root.classList.toggle('is-done', !n);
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
        var topic = url.pathname.match(/^\/t\/(?:[^/]+\/)?(\d+)(?:\/(\d+))?/);
        a.addEventListener('click', function (event) {
            if (!topic || !window.NautasOpenTopic || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
                return;
            }
            event.preventDefault();
            window.NautasOpenTopic({id: topic[1], post: Number(topic[2]), title: item.title, url: url.href});
        });
        return a;
    };

    var fill = function (box, entry) {
        var nodes = entry.answer.split('\n\n').map(function (text) {
            return el('p', null, text);
        });
        var found = entry.links.map(link).filter(Boolean);
        if (found.length) {
            var links = el('div', 'cn-anonist-links');
            links.append.apply(links, found);
            nodes.push(el('p', 'cn-anonist-label', root.dataset.links), links);
        }
        if (entry.next) {
            var next = el('button', 'cn-anonist-follow', entry.next);
            next.type = 'button';
            next.addEventListener('click', function () {
                start(entry.next);
            });
            nodes.push(next);
        }
        box.replaceChildren.apply(box, nodes);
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
            var entry = {question: question, answer: String(body.answer), links: body.links || [], next: String(body.next || '')};
            fill(box, entry);
            chat.push(entry);
            if (store.chats[0] !== chat) {
                store.chats = [chat].concat(store.chats).slice(0, KEPT);
            }
            store.open = true;
            store.asked = DAILY - left() + 1;
            store.day = new Date().toDateString();
            save();
            count();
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
        if (!question || send.disabled || !left()) {
            return;
        }
        var box = add(question);
        input.value = '';
        ask(question, box);
    };

    var resume = function () {
        chat.forEach(function (entry) {
            var box = add(entry.question);
            fill(box, entry);
            show(box.parentNode);
        });
    };

    // The conversations before this one, on the first screen.
    var list = function () {
        past.hidden = !store.chats.length;
        past.querySelector('ul').replaceChildren.apply(past.querySelector('ul'), store.chats.map(function (old) {
            var item = el('li');
            var button = item.appendChild(el('button', null, old[0].question));
            button.type = 'button';
            button.addEventListener('click', function () {
                chat = old;
                store.chats = [old].concat(store.chats.filter(function (other) {
                    return other !== old;
                }));
                store.open = true;
                save();
                resume();
            });
            return item;
        }));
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
        store.open = false;
        save();
        list();
        log.replaceChildren();
        root.classList.remove('is-chat');
        fresh.hidden = true;
        send.disabled = false;
        input.placeholder = placeholder;
        input.focus();
    });
    past.querySelector('.cn-anonist-clear').addEventListener('click', function () {
        if (window.confirm(root.dataset.clear)) {
            store.chats = [];
            save();
            list();
            input.focus();
        }
    });
    // The page may have stayed open since yesterday.
    document.addEventListener('visibilitychange', count);

    // A story open beside the talk is not a modal: Escape is ours to handle.
    root.addEventListener('keydown', function (event) {
        var story = root.querySelector('dialog[open]');
        if (event.key === 'Escape' && story) {
            story.close();
        }
    });

    try {
        var saved = JSON.parse(window.localStorage.getItem(STORE));
        if (saved && Array.isArray(saved.chats)) {
            store = saved;
        }
        if (store.open && store.chats.length) {
            chat = store.chats[0];
            resume();
        }
    } catch (e) {}
    list();
    count();
    send.disabled = false;
})();
