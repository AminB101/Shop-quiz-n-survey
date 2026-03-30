/**
 * Shop Quiz & Survey Embed Widget
 *
 * Detects the Shopify store locale (or browser language) and renders
 * the quiz/survey in the visitor's language.
 *
 * QUIZ — add to your Shopify theme:
 *   <div data-shop-quiz
 *        data-quiz-id="home-decor"
 *        data-store-domain="{{ shop.permanent_domain }}">
 *   </div>
 *   <script src="https://YOUR-API-DOMAIN/quiz-embed.js"></script>
 *
 * SURVEY — add to your Shopify theme:
 *   <div data-shop-survey
 *        data-survey-id="satisfaction"
 *        data-question="How satisfied are you?"
 *        data-options="Very satisfied|Satisfied|Neutral|Dissatisfied">
 *   </div>
 *   <script src="https://YOUR-API-DOMAIN/quiz-embed.js"></script>
 */
(function () {
    'use strict';

    /* ── helpers ─────────────────────────────────────────────────── */

    function escHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function escAttr(str) {
        if (!str) return '';
        return String(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    /* ── RTL languages ───────────────────────────────────────────── */

    var RTL_LOCALES = { ar: true, he: true };

    function isRTL(locale) {
        var base = locale.toLowerCase().split(/[-_]/)[0];
        return !!RTL_LOCALES[base];
    }

    /* ── locale detection ────────────────────────────────────────── */

    function getLocale() {
        // 1. Shopify JS object (most reliable on Shopify stores)
        //    Shopify.locale is already the full BCP-47 tag, e.g. "pt-BR", "es"
        if (window.Shopify && window.Shopify.locale) {
            return window.Shopify.locale;
        }
        // 2. HTML lang attribute set by Shopify via {{ request.locale.iso_code }}
        var htmlLang = document.documentElement.lang;
        if (htmlLang && htmlLang !== 'und' && htmlLang.length >= 2) {
            return htmlLang;
        }
        // 3. Browser language (preserves full tags like "pt-BR")
        return navigator.language || navigator.userLanguage || 'en';
    }

    /* ── derive API base from this script's src ──────────────────── */

    function getApiBase() {
        // Prefer explicit global config
        if (window.ShopQuizConfig && window.ShopQuizConfig.apiBase) {
            return window.ShopQuizConfig.apiBase.replace(/\/$/, '');
        }
        var scripts = document.querySelectorAll('script[src*="quiz-embed"]');
        if (scripts.length) {
            try {
                var u = new URL(scripts[scripts.length - 1].src);
                return u.origin;
            } catch (e) { /* fall through */ }
        }
        return window.location.origin;
    }

    var API_BASE = getApiBase();

    /* ── fetch translations ──────────────────────────────────────── */

    function loadTranslations(locale) {
        // Pass the full locale tag so the API can distinguish pt-BR vs pt-PT, etc.
        return fetch(API_BASE + '/api/quiz-translations?locale=' + encodeURIComponent(locale))
            .then(function (r) { return r.json(); })
            .catch(function () { return null; });
    }

    /* ════════════════════════════════════════════════════════════════
       QUIZ WIDGET
    ════════════════════════════════════════════════════════════════ */

    function QuizWidget(container, translations, config) {
        this.el = container;
        this.t = translations.quiz;
        this.config = config;
        this.step = 0;               // 0 = intro, 1..n = questions, n+1 = email
        this.answers = [];
        this.questions = this.t.questions || [];
        // Apply RTL direction for Arabic / Hebrew
        if (isRTL(config.locale)) {
            this.el.setAttribute('dir', 'rtl');
        }
        this._render();
    }

    QuizWidget.prototype._render = function () {
        this.el.innerHTML = '';
        this.el.style.cssText = [
            'font-family:inherit',
            'max-width:620px',
            'margin:0 auto',
            'padding:24px 20px',
            'box-sizing:border-box'
        ].join(';');

        if (this.step === 0) {
            this._renderIntro();
        } else if (this.step <= this.questions.length) {
            this._renderQuestion(this.questions[this.step - 1]);
        } else {
            this._renderEmail();
        }
    };

    /* ── intro screen ──────────────────────────────────────────── */
    QuizWidget.prototype._renderIntro = function () {
        var self = this;
        var t = this.t;

        this.el.innerHTML =
            '<div style="text-align:center;padding:40px 20px;">' +
            '<h2 style="font-size:1.75em;margin:0 0 12px;line-height:1.2;">' + escHtml(t.title) + '</h2>' +
            '<p style="color:#666;margin:0 0 32px;font-size:1em;line-height:1.5;">' + escHtml(t.subtitle) + '</p>' +
            '<button id="_sqz_start" style="' + btnStyle('#222', '#fff') + '">' + escHtml(t.start_button) + '</button>' +
            '</div>';

        this.el.querySelector('#_sqz_start').addEventListener('click', function () {
            self.step = 1;
            self._render();
        });
    };

    /* ── question screen ───────────────────────────────────────── */
    QuizWidget.prototype._renderQuestion = function (question) {
        var self = this;
        var t = this.t;
        var total = this.questions.length;
        var current = this.step;

        var progressPct = Math.round(((current - 1) / total) * 100);

        var optionsHtml = (question.options || []).map(function (opt) {
            return '<button class="_sqz_opt" data-id="' + escAttr(opt.id) + '" style="' + optBtnStyle() + '">' +
                escHtml(opt.label) + '</button>';
        }).join('');

        var backHtml = current > 1
            ? '<button id="_sqz_back" style="' + ghostBtnStyle() + '">' + escHtml(t.back_button) + '</button>'
            : '';

        this.el.innerHTML =
            // progress bar
            '<div style="height:4px;background:#eee;border-radius:2px;margin-bottom:24px;">' +
            '<div style="height:4px;background:#222;border-radius:2px;width:' + progressPct + '%;transition:width .3s;"></div>' +
            '</div>' +
            '<p style="font-size:0.8em;color:#999;margin:0 0 8px;">' + current + ' / ' + total + '</p>' +
            '<h3 style="font-size:1.2em;margin:0 0 20px;line-height:1.4;">' + escHtml(question.text) + '</h3>' +
            '<div id="_sqz_opts">' + optionsHtml + '</div>' +
            '<div style="margin-top:20px;">' + backHtml + '</div>';

        this.el.querySelectorAll('._sqz_opt').forEach(function (btn) {
            // hover effect
            btn.addEventListener('mouseenter', function () { this.style.borderColor = '#222'; this.style.background = '#f5f5f5'; });
            btn.addEventListener('mouseleave', function () { this.style.borderColor = '#ddd'; this.style.background = '#fff'; });

            btn.addEventListener('click', function () {
                self.answers[current - 1] = {
                    question_id: question.id,
                    option_id: this.dataset.id
                };
                self.step++;
                self._render();
            });
        });

        var backBtn = this.el.querySelector('#_sqz_back');
        if (backBtn) {
            backBtn.addEventListener('click', function () {
                self.step--;
                self._render();
            });
        }
    };

    /* ── email / submit screen ─────────────────────────────────── */
    QuizWidget.prototype._renderEmail = function () {
        var self = this;
        var t = this.t;

        this.el.innerHTML =
            '<div style="text-align:center;padding:20px 0;">' +
            '<h3 style="font-size:1.2em;margin:0 0 8px;">' + escHtml(t.email_label) + '</h3>' +
            '<input id="_sqz_email" type="email" placeholder="' + escAttr(t.email_placeholder) + '" ' +
            'style="width:100%;max-width:320px;padding:12px 14px;border:1px solid #ddd;border-radius:4px;font-size:1em;box-sizing:border-box;margin-bottom:16px;">' +
            '<br>' +
            '<button id="_sqz_back2" style="' + ghostBtnStyle() + 'margin-right:10px;">' + escHtml(t.back_button) + '</button>' +
            '<button id="_sqz_submit" style="' + btnStyle('#222', '#fff') + '">' + escHtml(t.submit_button) + '</button>' +
            '</div>';

        this.el.querySelector('#_sqz_back2').addEventListener('click', function () {
            self.step--;
            self._render();
        });

        this.el.querySelector('#_sqz_submit').addEventListener('click', function () {
            var email = self.el.querySelector('#_sqz_email').value.trim();
            self._submit(email);
        });
    };

    /* ── submit answers ────────────────────────────────────────── */
    QuizWidget.prototype._submit = function (email) {
        var self = this;
        var t = this.t;
        var cfg = this.config;

        this.el.innerHTML =
            '<div style="text-align:center;padding:48px 20px;">' +
            '<p style="color:#666;font-size:1em;">' + escHtml(t.loading) + '</p>' +
            '</div>';

        var payload = {
            quiz_id: cfg.quizId,
            store_domain: cfg.storeDomain,
            answers: this.answers,
            locale: cfg.locale,
            session_id: 'sqz_' + Date.now(),
            timestamp: new Date().toISOString()
        };
        if (email) payload.email = email;

        fetch(API_BASE + '/api/quiz-submit', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        })
            .then(function (r) { return r.json(); })
            .then(function (data) { self._renderResults(data); })
            .catch(function () {
                self.el.innerHTML =
                    '<div style="text-align:center;padding:48px;color:#c00;">' +
                    '<p>' + escHtml(t.error) + '</p>' +
                    '</div>';
            });
    };

    /* ── results screen ────────────────────────────────────────── */
    QuizWidget.prototype._renderResults = function (data) {
        var t = this.t;
        var products = (data && data.products) || [];

        var productsHtml = '';
        if (products.length > 0) {
            var cards = products.map(function (p) {
                var imgHtml = p.image_url
                    ? '<img src="' + escAttr(p.image_url) + '" alt="" style="width:100%;height:160px;object-fit:cover;display:block;">'
                    : '';
                var priceHtml = p.price
                    ? '<p style="margin:4px 0 0;color:#555;font-size:0.82em;">$' + (p.price / 100).toFixed(2) + '</p>'
                    : '';
                var linkHtml = p.handle
                    ? '<a href="/products/' + escAttr(p.handle) + '" style="display:inline-block;margin-top:10px;padding:7px 14px;background:#222;color:#fff;text-decoration:none;border-radius:4px;font-size:0.8em;">' + escHtml(t.view_product) + '</a>'
                    : '';
                return '<div style="border:1px solid #eee;border-radius:8px;overflow:hidden;">' +
                    imgHtml +
                    '<div style="padding:12px;">' +
                    '<p style="margin:0;font-weight:600;font-size:0.88em;line-height:1.3;">' + escHtml(p.title || '') + '</p>' +
                    priceHtml + linkHtml +
                    '</div></div>';
            }).join('');

            productsHtml =
                '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:16px;margin-top:24px;">' +
                cards + '</div>';
        } else {
            productsHtml = '<p style="color:#666;margin-top:24px;text-align:center;">' + escHtml(t.no_results) + '</p>';
        }

        this.el.innerHTML =
            '<div style="text-align:center;margin-bottom:8px;">' +
            '<h2 style="font-size:1.5em;margin:0 0 8px;">' + escHtml(t.results_title) + '</h2>' +
            '<p style="color:#666;margin:0;">' + escHtml(t.results_subtitle) + '</p>' +
            '</div>' +
            productsHtml;
    };

    /* ════════════════════════════════════════════════════════════════
       SURVEY WIDGET
    ════════════════════════════════════════════════════════════════ */

    function SurveyWidget(container, translations, config) {
        this.el = container;
        this.t = translations.survey;
        this.config = config;
        // Apply RTL direction for Arabic / Hebrew
        if (isRTL(config.locale)) {
            this.el.setAttribute('dir', 'rtl');
        }
        this._render();
        this._logView();
    }

    SurveyWidget.prototype._render = function () {
        var self = this;
        var t = this.t;
        var options = this.config.options || [];

        var optsHtml = options.map(function (opt) {
            return '<button class="_sqz_sopt" data-value="' + escAttr(opt) + '" style="' + surveyOptStyle() + '">' +
                escHtml(opt) + '</button>';
        }).join('');

        this.el.innerHTML =
            '<div style="padding:16px 20px;background:#fff;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,0.08);">' +
            '<p style="font-weight:600;margin:0 0 14px;font-size:1em;">' + escHtml(this.config.question || t.title) + '</p>' +
            '<div id="_sqz_sopts">' + optsHtml + '</div>' +
            '<p id="_sqz_smsg" style="display:none;color:#2a7d4f;margin:10px 0 0;font-size:0.9em;">' + escHtml(t.thank_you) + '</p>' +
            '</div>';

        this.el.querySelectorAll('._sqz_sopt').forEach(function (btn) {
            btn.addEventListener('mouseenter', function () { this.style.background = '#f0f0f0'; });
            btn.addEventListener('mouseleave', function () { this.style.background = '#fff'; });
            btn.addEventListener('click', function () { self._submit(this.dataset.value); });
        });
    };

    SurveyWidget.prototype._submit = function (response) {
        var cfg = this.config;

        fetch(API_BASE + '/api/surveys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                surveyId: cfg.surveyId,
                type: cfg.type || 'survey',
                action: 'submit',
                response: response,
                locale: cfg.locale,
                url: window.location.href,
                details: ''
            })
        }).catch(function () { /* best-effort */ });

        var optsEl = this.el.querySelector('#_sqz_sopts');
        var msgEl = this.el.querySelector('#_sqz_smsg');
        if (optsEl) optsEl.style.display = 'none';
        if (msgEl) msgEl.style.display = 'block';
    };

    SurveyWidget.prototype._logView = function () {
        var cfg = this.config;
        fetch(API_BASE + '/api/surveys', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                surveyId: cfg.surveyId,
                type: cfg.type || 'survey',
                action: 'view',
                locale: cfg.locale,
                url: window.location.href
            })
        }).catch(function () { /* best-effort */ });
    };

    /* ════════════════════════════════════════════════════════════════
       STYLE HELPERS
    ════════════════════════════════════════════════════════════════ */

    function btnStyle(bg, color) {
        return [
            'background:' + bg,
            'color:' + color,
            'border:none',
            'padding:13px 30px',
            'font-size:1em',
            'border-radius:4px',
            'cursor:pointer',
            'font-family:inherit'
        ].join(';');
    }

    function ghostBtnStyle() {
        return [
            'background:#fff',
            'color:#333',
            'border:1px solid #ccc',
            'padding:11px 22px',
            'font-size:1em',
            'border-radius:4px',
            'cursor:pointer',
            'font-family:inherit'
        ].join(';');
    }

    function optBtnStyle() {
        return [
            'display:block',
            'width:100%',
            'text-align:left',
            'padding:13px 16px',
            'margin:8px 0',
            'border:2px solid #ddd',
            'border-radius:4px',
            'background:#fff',
            'font-size:1em',
            'cursor:pointer',
            'font-family:inherit',
            'transition:border-color .15s,background .15s'
        ].join(';');
    }

    function surveyOptStyle() {
        return [
            'padding:8px 18px',
            'margin:4px 4px 4px 0',
            'border:1px solid #ddd',
            'border-radius:20px',
            'background:#fff',
            'font-size:0.9em',
            'cursor:pointer',
            'font-family:inherit',
            'transition:background .15s'
        ].join(';');
    }

    /* ════════════════════════════════════════════════════════════════
       INITIALISATION
    ════════════════════════════════════════════════════════════════ */

    function init() {
        var quizEls = document.querySelectorAll('[data-shop-quiz]');
        var surveyEls = document.querySelectorAll('[data-shop-survey]');

        if (!quizEls.length && !surveyEls.length) return;

        var locale = getLocale();

        loadTranslations(locale).then(function (translations) {
            if (!translations) return;

            quizEls.forEach(function (el) {
                var storeDomain = el.dataset.storeDomain ||
                    (window.Shopify && window.Shopify.shop) ||
                    window.location.hostname;
                new QuizWidget(el, translations, {
                    quizId: el.dataset.quizId || 'default',
                    storeDomain: storeDomain,
                    locale: locale
                });
            });

            surveyEls.forEach(function (el) {
                var options = (el.dataset.options || '').split('|').filter(Boolean);
                new SurveyWidget(el, translations, {
                    surveyId: el.dataset.surveyId || 'default',
                    type: el.dataset.type || 'survey',
                    question: el.dataset.question || '',
                    options: options,
                    locale: locale
                });
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
