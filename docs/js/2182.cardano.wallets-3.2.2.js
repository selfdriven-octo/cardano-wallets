/*
	cardanowallets.io 3.2.2
	No libraries. Reads the same JSON as 2.x:
	  data/cardano-wallets.json       -> cardano.wallets.data[]
	  data/cardano-wallets-news.json  -> cardano.wallets.news.data[]
	Everything from the JSON goes through esc() / safeUrl() before it reaches the page.

	Supported by the selfdriven Foundation. A companion of dSociety.io.
*/

(function ()
{
	'use strict';

	var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(window.location.hostname) || window.location.protocol === 'file:';

	if (window.location.protocol === 'http:' && !LOCAL)
	{
		window.location.replace(window.location.href.replace(/^http:/, 'https:'));
		return;
	}

	var RAW = 'https://raw.githubusercontent.com/selfdriven-octo/cardano-wallets/main/data/';
	var NEXT = /\/next(\.html)?\/?$/.test(window.location.pathname);

	var urls =
	{
		wallets: RAW + (NEXT ? 'cardano-wallets-next.json' : 'cardano-wallets.json'),
		news: RAW + 'cardano-wallets-news.json'
	};

	/* A page can hand over data it already has (used by offline previews). */
	var embedded = window.cardanoWalletsData || {};

	/* Names a wallet may inject under window.cardano, where they differ from its data name. */
	var CIP30_NAMES =
	{
		eternl: ['eternl', 'ccvault'],
		typhon: ['typhon', 'typhoncip30']
	};

	/*
		Card colours, by wallet name. Each was sampled from the wallet's own icon.
		  card  a colour or gradient for the card
		  glow  one flat colour for the shadow (needed when card is a gradient)
		  ink   'light' or 'dark' lettering (worked out from the colour when left out)
		A wallet that is not listed here still gets a colour: the page samples its icon.
	*/
	var CARDS =
	{
		'adalite':     { card: '#dc1a6e' },
		'begin':       { card: '#3314fb' },
		'brave':       { card: '#ff4a1c' },
		'coinwallet':  { card: '#69c481' },
		'daedalus':    { card: '#35b56a' },
		'ellipal':     { card: '#1c66ea' },
		'eternl':      { card: 'linear-gradient(135deg, #ff9a3d 0%, #fc5767 32%, #995afc 68%, #67a8fd 100%)', glow: '#995afc', ink: 'dark' },
		'eternl-beta': { card: '#ffc001' },
		'exodus':      { card: 'linear-gradient(135deg, #7a52f5, #2d63e6)', glow: '#2d63e6', ink: 'light' },
		'gamechanger': { card: 'linear-gradient(135deg, #2800ff, #8800ff)', glow: '#6801ff', ink: 'light' },
		'gerowallet':  { card: 'linear-gradient(45deg, #00366b 58%, #03b7ba 100%)', glow: '#00366b', ink: 'light' },
		'keystone':    { card: 'linear-gradient(45deg, #111213 60%, #3d71ff 100%)', glow: '#111213', ink: 'light' },
		'lace':        { card: 'linear-gradient(135deg, #ff93d8, #feac68)', glow: '#ff97c8', ink: 'dark' },
		'ledger':      { card: '#0b0b0d' },
		'mantium':     { card: '#36d6fe' },
		'nufi':        { card: '#c6ff00' },
		'poki':        { card: '#171717' },
		'tangem':      { card: '#0b0b0d' },
		'trezor':      { card: '#0b0b0d' },
		'trustwallet': { card: 'linear-gradient(45deg, #1b00ff 52%, #0a6cf0 100%)', glow: '#1b00ff', ink: 'light' },
		'typhon':      { card: '#385ba8' },
		'vespr':       { card: '#000000' }
	};

	var sampled = {};   /* colours worked out from icons this visit, by wallet name */

	var state =
	{
		all: [],
		order: [],      /* wallet names in this visit's shuffled order, for the fan of cards */
		text: '',
		simple: false,
		dgov: false,
		midnight: false,
		beta: false
	};

	var el = {};
	['wallet-tools', 'wallet-search', 'filter-simple', 'filter-dgov', 'filter-midnight', 'filter-beta', 'wallet-count',
		'wallet-midnight-hint', 'wallet-list', 'wallet-empty', 'wallet-empty-text', 'wallet-include-beta', 'wallet-clear',
		'wallet-error', 'wallet-retry', 'wallet-news-view', 'news-suggest', 'news-suggest-toggle',
		'theme-toggle', 'wallet-deck', 'wallet-sticker',
		'wallet-assets', 'assets-head', 'assets-icon', 'assets-title', 'assets-host', 'assets-body'].forEach(function (id) { el[id] = document.getElementById(id); });

	/* ---------- Helpers ---------- */

	function esc(value)
	{
		return String(value == null ? '' : value).replace(/[&<>"']/g, function (c)
		{
			return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
		});
	}

	function safeUrl(value)
	{
		try
		{
			var url = new URL(String(value || '').trim());
			return (url.protocol === 'https:' || url.protocol === 'http:') ? url : null;
		}
		catch (e) { return null; }
	}

	function list(value)
	{
		return Array.isArray(value) ? value : [];
	}

	function has(values, value)
	{
		return list(values).indexOf(value) !== -1;
	}

	function slugOf(wallet)
	{
		return String(wallet.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
	}

	function iconOf(wallet)
	{
		var icon = wallet.images && wallet.images.icon;
		return (typeof icon === 'string' && /^[a-z0-9][a-z0-9._-]*\.svg$/i.test(icon)) ? icon : 'blank.icon.svg';
	}

	function iconSrc(icon)
	{
		return 'images/svg/' + icon;
	}

	function getJSON(url)
	{
		var controller = ('AbortController' in window) ? new AbortController() : null;
		var timer = controller ? setTimeout(function () { controller.abort(); }, 12000) : null;

		return fetch(url, { cache: 'no-store', signal: controller ? controller.signal : undefined })
			.then(function (response)
			{
				if (!response.ok) { throw new Error('HTTP ' + response.status); }
				return response.json();
			})
			.finally(function () { if (timer) { clearTimeout(timer); } });
	}

	function isInstalled(wallet)
	{
		var injected = window.cardano;
		if (!injected || typeof injected !== 'object') { return false; }

		return (CIP30_NAMES[wallet.name] || [wallet.name]).some(function (name)
		{
			try { return injected[name] != null; }
			catch (e) { return false; }
		});
	}

	/* The wallet's CIP-30 entry point, when it has one this page can ask. Looking it up asks the wallet nothing. */
	function providerOf(wallet)
	{
		var injected = window.cardano;
		var found = null;
		if (!injected || typeof injected !== 'object') { return null; }

		(CIP30_NAMES[wallet.name] || [wallet.name]).some(function (name)
		{
			try
			{
				if (injected[name] && typeof injected[name].enable === 'function') { found = injected[name]; }
			}
			catch (e) {}

			return Boolean(found);
		});

		return found;
	}

	/* ---------- Card colours ---------- */

	function luminance(hex)
	{
		var n = parseInt(hex.slice(1), 16);
		var rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(function (v)
		{
			v /= 255;
			return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
		});
		return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
	}

	/* White lettering where it reaches 4.5:1; dark lettering everywhere else. */
	function inkFor(hex)
	{
		return (1.05 / (luminance(hex) + 0.05) >= 4.5) ? 'light' : 'dark';
	}

	function cardOf(wallet)
	{
		var card = CARDS[wallet.name] || sampled[wallet.name];
		if (!card) { return null; }

		var flat = /^#[0-9a-f]{6}$/i.test(card.card);
		return {
			card: card.card,
			glow: card.glow || (flat ? card.card : '#0033ad'),
			ink: card.ink || (flat ? inkFor(card.card) : 'light')
		};
	}

	function cardVars(wallet)
	{
		var card = cardOf(wallet);
		if (!card) { return []; }

		return [
			['--card', card.card],
			['--card-glow', card.glow],
			['--card-ink', 'var(--card-ink-' + (card.ink === 'dark' ? 'dark' : 'light') + ')'],
			/* The other ink: what reads on top of the lettering colour. --card can be a gradient, so it cannot serve. */
			['--card-ink-on', 'var(--card-ink-' + (card.ink === 'dark' ? 'light' : 'dark') + ')']
		];
	}

	function cardStyle(wallet)
	{
		return cardVars(wallet).map(function (pair) { return pair[0] + ':' + pair[1]; }).join(';');
	}

	/*
		For a wallet with no entry in CARDS: take the icon's strongest colour.
		Pixels are bucketed coarsely and weighted by saturation, white and transparent ones ignored.
	*/
	function sampleIcon(img)
	{
		try
		{
			var size = 32;
			var canvas = document.createElement('canvas');
			canvas.width = canvas.height = size;

			var context = canvas.getContext('2d', { willReadFrequently: true });
			context.drawImage(img, 0, 0, size, size);

			var data = context.getImageData(0, 0, size, size).data;
			var buckets = {};
			var best = null;

			for (var i = 0; i < data.length; i += 4)
			{
				var r = data[i], g = data[i + 1], b = data[i + 2];
				if (data[i + 3] < 128) { continue; }

				var max = Math.max(r, g, b), min = Math.min(r, g, b);
				if (min > 232) { continue; }

				var key = (r >> 4) + ',' + (g >> 4) + ',' + (b >> 4);
				var bucket = buckets[key] || (buckets[key] = { n: 0, weight: 0, r: 0, g: 0, b: 0 });

				bucket.n++;
				bucket.weight += 1 + 3 * (max ? (max - min) / max : 0);
				bucket.r += r; bucket.g += g; bucket.b += b;

				if (!best || bucket.weight > best.weight) { best = bucket; }
			}

			if (!best) { return null; }

			return '#' + [best.r, best.g, best.b].map(function (sum)
			{
				return ('0' + Math.round(sum / best.n).toString(16)).slice(-2);
			}).join('');
		}
		catch (e) { return null; }
	}

	/* Give a wallet's card and its slot in the fan the colour that was just worked out. */
	function paint(name)
	{
		var wallet = state.all.filter(function (w) { return w.name === name; })[0];
		if (!wallet) { return; }

		var vars = cardVars(wallet);

		Array.prototype.forEach.call(document.querySelectorAll('[data-name]'), function (node)
		{
			if (node.getAttribute('data-name') !== name) { return; }

			var target = node.classList.contains('slot') ? node : node.querySelector('.face');
			if (!target) { return; }

			vars.forEach(function (pair) { target.style.setProperty(pair[0], pair[1]); });
		});
	}

	/* Icons load lazily, so listen once at the top instead of per image. */
	document.addEventListener('load', function (event)
	{
		var img = event.target;
		if (!img || img.tagName !== 'IMG' || !img.hasAttribute('data-sample')) { return; }

		var name = img.getAttribute('data-sample');
		if (CARDS[name] || sampled[name]) { return; }

		var colour = sampleIcon(img);
		if (!colour) { return; }

		sampled[name] = { card: colour };
		paint(name);
	}, true);

	/* ---------- Wallets ---------- */

	function matches(wallet, ignoreBeta)
	{
		if (state.text)
		{
			var haystack = [wallet.name, wallet.caption].concat(list(wallet.description)).join(' ').toLowerCase();
			if (haystack.indexOf(state.text.toLowerCase()) === -1) { return false; }
		}

		if (!ignoreBeta && !state.beta && has(wallet.statuses, 'testing')) { return false; }
		if (state.simple && !has(wallet['user-experiences'], 'keep-it-simple')) { return false; }
		if (state.dgov && !has(wallet['user-experiences'], 'dgov')) { return false; }
		if (state.midnight && !has(wallet.networks, 'midnight')) { return false; }

		return true;
	}

	function tile(wallet)
	{
		var url = safeUrl(wallet.url);
		var name = String(wallet.name || '');
		var caption = wallet.caption || name;
		var slug = slugOf(wallet);
		var needsSample = !CARDS[name] && !sampled[name];

		var facts = [];
		var notes = [];
		list(wallet.description).forEach(function (line)
		{
			line = String(line);
			if (/^\s*!!/.test(line)) { notes.push(line.replace(/^\s*!!\s*/, '')); }
			else { facts.push(line); }
		});

		return [
			'<li class="tile" id="wallet-', esc(slug), '" data-name="', esc(name), '">',
				'<div class="face', (wallet._askable ? ' face-ask' : ''), '" style="', esc(cardStyle(wallet)), '">',
					'<span class="app"><img src="', esc(iconSrc(iconOf(wallet))), '" alt="" width="40" height="40" loading="lazy" decoding="async"',
						(needsSample ? ' data-sample="' + esc(name) + '"' : ''), '></span>',
					(has(wallet.statuses, 'testing') ? '<span class="flag flag-beta">Beta</span>' : ''),
					(url ? '<svg class="icon out" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16.5 7.5M9.5 7.5h7v7"/></svg>' : ''),
					'<h2>',
						(url
							? '<a href="' + esc(url.href) + '" target="_blank" rel="noopener">' + esc(caption) + '</a>'
							: esc(caption)),
					'</h2>',
					(url ? '<p class="host">' + esc(url.hostname.replace(/^www\./, '')) + '</p>' : ''),
					(wallet._askable
						? '<button class="ask" type="button" data-assets="' + esc(name) + '" aria-label="Show the assets in ' + esc(caption) + '" title="Show the assets in this wallet">' + ASK_ICON + '</button>'
						: ''),
				'</div>',
				'<div class="below">',
					(wallet._installed ? '<p class="flags"><span class="flag flag-here">Installed in this browser</span></p>' : ''),
					(facts.length
						? '<ul class="facts" role="list">' + facts.map(function (fact) { return '<li>' + esc(fact) + '</li>'; }).join('') + '</ul>'
						: ''),
					notes.map(function (note) { return '<p class="note">' + esc(note) + '</p>'; }).join(''),
				'</div>',
			'</li>'
		].join('');
	}

	var ADD_SLOT = [
		'<li class="tile tile-add">',
			'<a class="face face-add" href="https://github.com/selfdriven-octo/cardano-wallets/blob/main/data/cardano-wallets.json" target="_blank" rel="noopener">',
				'<span class="plus" aria-hidden="true">+</span>',
				'<b>Your wallet here</b>',
				'<span>Wallet developers: add or update your wallet with a pull request.</span>',
			'</a>',
		'</li>'
	].join('');

	/* ---------- The fan of cards in the pocket ---------- */

	function shuffle(items)
	{
		for (var i = items.length - 1; i > 0; i--)
		{
			var j = Math.floor(Math.random() * (i + 1));
			var swap = items[i]; items[i] = items[j]; items[j] = swap;
		}
		return items;
	}

	/* One slot per wallet, in an order shuffled on every visit so no wallet owns the front of the fan. */
	function buildDeck()
	{
		state.order = shuffle(state.all.map(function (wallet) { return wallet.name; }));

		var byName = {};
		state.all.forEach(function (wallet) { byName[wallet.name] = wallet; });

		el['wallet-deck'].innerHTML = state.order.map(function (name)
		{
			var wallet = byName[name];
			var needsSample = !CARDS[name] && !sampled[name];

			return [
				'<a class="slot" href="#wallet-', esc(slugOf(wallet)), '" tabindex="-1" data-name="', esc(name), '" style="', esc(cardStyle(wallet)), '">',
					'<span class="mini">',
						'<span class="app"><img src="', esc(iconSrc(iconOf(wallet))), '" alt="" width="34" height="34" decoding="async"',
							(needsSample ? ' data-sample="' + esc(name) + '"' : ''), '></span>',
						'<span class="mini-name">', esc(wallet.caption || name), '</span>',
					'</span>',
				'</a>'
			].join('');
		}).join('');
	}

	/* Put the wallets that are showing into the fan (as many as fit) and sink the rest. */
	function layoutDeck(shown)
	{
		var deck = el['wallet-deck'];
		var showing = {};
		shown.forEach(function (wallet) { showing[wallet.name] = true; });

		var styles = window.getComputedStyle(deck);
		var room = deck.clientWidth - parseFloat(styles.paddingLeft) - parseFloat(styles.paddingRight);
		var most = Math.max(1, Math.floor(room / (parseFloat(styles.getPropertyValue('--slot')) || 48)));

		var fan = [];
		Array.prototype.forEach.call(deck.children, function (slot)
		{
			var on = Boolean(showing[slot.getAttribute('data-name')]) && fan.length < most;
			slot.classList.toggle('is-in', on);
			if (on) { fan.push(slot); }
		});

		var middle = (fan.length - 1) / 2;

		fan.forEach(function (slot, j)
		{
			var t = middle ? (j - middle) / middle : 0;                 /* -1 at the left edge, 1 at the right */
			var wobble = ((j * 37) % 7 - 3) * 0.6;                      /* a hand of cards is never perfectly even */

			slot.style.setProperty('--r', (t * 9 + wobble).toFixed(2) + 'deg');
			slot.style.setProperty('--y', Math.round(t * t * 20 + Math.abs(wobble) * 2) + 'px');
			slot.style.setProperty('--j', j);
		});
	}

	function render()
	{
		var shown = state.all.filter(function (wallet) { return matches(wallet, false); });

		shown.forEach(function (wallet)
		{
			wallet._installed = isInstalled(wallet);
			wallet._askable = Boolean(providerOf(wallet));
		});

		/* With nothing narrowing the list, the row ends on an empty slot for a wallet that is not here yet. */
		var open = (!state.text && !state.simple && !state.dgov && !state.midnight);

		el['wallet-list'].innerHTML = shown.map(tile).join('') + (open ? ADD_SLOT : '');
		el['wallet-list'].removeAttribute('aria-busy');
		el['wallet-list'].hidden = (shown.length === 0);
		el['wallet-error'].hidden = true;

		/* "Midnight" needs saying what it means: every Cardano wallet can hold NIGHT as a token. */
		el['wallet-midnight-hint'].hidden = !state.midnight;

		el['wallet-count'].textContent = shown.length + (shown.length === 1 ? ' wallet' : ' wallets');

		el['wallet-sticker'].hidden = false;
		el['wallet-sticker'].querySelector('b').textContent = shown.length;
		el['wallet-sticker'].querySelector('span').textContent = (shown.length === 1 ? 'wallet' : 'wallets');

		layoutDeck(shown);

		var empty = (shown.length === 0);
		el['wallet-empty'].hidden = !empty;

		if (empty)
		{
			var hiddenBeta = state.all.filter(function (wallet) { return matches(wallet, true); }).length;

			el['wallet-include-beta'].hidden = (hiddenBeta === 0);
			el['wallet-empty-text'].textContent = (hiddenBeta === 0
				? 'No wallets match your search and filters.'
				: (hiddenBeta === 1 ? '1 beta wallet matches.' : hiddenBeta + ' beta wallets match.') + ' Beta wallets are hidden until you include them.');
		}
	}

	function syncControls()
	{
		el['wallet-search'].value = state.text;
		el['filter-simple'].checked = state.simple;
		el['filter-dgov'].checked = state.dgov;
		el['filter-midnight'].checked = state.midnight;
		el['filter-beta'].checked = state.beta;
	}

	function showWallets(data)
	{
		var wallets = data && data.cardano && data.cardano.wallets && data.cardano.wallets.data;
		if (!Array.isArray(wallets)) { throw new Error('Unexpected wallet data'); }

		state.all = wallets.filter(function (wallet) { return wallet && typeof wallet === 'object' && wallet.name; });

		/* Build the fan with every card sunk, let that paint, then deal. */
		var deck = el['wallet-deck'];
		deck.classList.remove('is-dealt');
		buildDeck();
		void deck.offsetWidth;

		render();

		setTimeout(function () { deck.classList.add('is-dealt'); }, 1600);

		/* A link straight to one wallet (#wallet-lace) can only land once the list exists. */
		var wanted = /^#wallet-[a-z0-9-]+$/.test(window.location.hash) && document.getElementById(window.location.hash.slice(1));
		if (wanted) { wanted.scrollIntoView(); }

		/* Wallet extensions can finish injecting after the page loads. */
		setTimeout(markInstalled, 2000);
	}

	function loadWallets()
	{
		el['wallet-error'].hidden = true;

		if (embedded.wallets)
		{
			try { showWallets(embedded.wallets); return; }
			catch (e) {}
		}

		getJSON(urls.wallets).then(showWallets).catch(function ()
		{
			el['wallet-list'].innerHTML = '';
			el['wallet-list'].removeAttribute('aria-busy');
			el['wallet-list'].hidden = true;
			el['wallet-empty'].hidden = true;
			el['wallet-count'].textContent = '';
			el['wallet-sticker'].hidden = true;
			el['wallet-error'].hidden = false;
		});
	}

	function markInstalled()
	{
		var changed = state.all.some(function (wallet)
		{
			return Boolean(wallet._installed) !== isInstalled(wallet) || Boolean(wallet._askable) !== Boolean(providerOf(wallet));
		});

		if (changed) { render(); }
	}

	/* ---------- What is in an installed wallet ----------
		The wallet button on an installed wallet's card asks that wallet to connect (CIP-30 enable)
		and reads two things from it: the network and the balance. It happens only on that
		click. No addresses, no UTXOs, no signing, and nothing read here leaves the page.
	*/

	var assets = { ticket: 0, wallet: null };
	var TOKEN_ROWS = 250;

	/* A wallet with its flap and clasp, drawn for the 24 unit icon grid. */
	var ASK_ICON = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M17 4.5H5.5a2 2 0 0 0 0 4h13a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-11"/><path d="M16.25 14h.5"/></svg>';

	function hexToBytes(hex)
	{
		hex = String(hex == null ? '' : hex).trim();
		if (hex.length > 4000000 || !/^(?:[0-9a-f]{2})+$/i.test(hex)) { throw new Error('balance: not hex'); }

		var bytes = new Uint8Array(hex.length / 2);
		for (var i = 0; i < bytes.length; i++) { bytes[i] = parseInt(hex.substr(i * 2, 2), 16); }
		return bytes;
	}

	function toHex(bytes)
	{
		var out = '';
		for (var i = 0; i < bytes.length; i++) { out += ('0' + bytes[i].toString(16)).slice(-2); }
		return out;
	}

	/*
		Just enough CBOR to read a balance: integers (as BigInt, they pass 2^53), byte and text
		strings (both kept as bytes), arrays, maps (as { pairs: [[key, value]] }) and tags.
		Anything else, or anything that runs past the end, throws.
	*/
	function decodeCbor(bytes)
	{
		var at = 0;
		var depth = 0;

		function take(count)
		{
			if (!(count >= 0) || at + count > bytes.length) { throw new Error('cbor: short'); }
			at += count;
			return bytes.subarray(at - count, at);
		}

		function big(chunk)
		{
			var n = BigInt(0);
			for (var i = 0; i < chunk.length; i++) { n = n * BigInt(256) + BigInt(chunk[i]); }
			return n;
		}

		function argument(info)
		{
			if (info < 24) { return BigInt(info); }
			if (info > 27) { throw new Error('cbor: argument'); }
			return big(take(1 << (info - 24)));
		}

		/* How many items follow. Each needs at least a byte, so a count beyond what is left is a lie. */
		function length(info)
		{
			var n = Number(argument(info));
			if (n > bytes.length - at) { throw new Error('cbor: count'); }
			return n;
		}

		function more()
		{
			if (at >= bytes.length) { throw new Error('cbor: short'); }
			if (bytes[at] === 0xff) { at++; return false; }
			return true;
		}

		function item()
		{
			if (++depth > 12) { throw new Error('cbor: depth'); }

			var first = take(1)[0];
			var major = first >> 5;
			var info = first & 31;
			var open = (info === 31);   /* indefinite length: items until a break byte */
			var out, n, i;

			if (major === 0) { out = argument(info); }
			else if (major === 1) { out = -BigInt(1) - argument(info); }
			else if (major === 2 || major === 3)
			{
				if (open)
				{
					var joined = [];
					while (more())
					{
						var part = item();
						if (!(part instanceof Uint8Array)) { throw new Error('cbor: chunk'); }
						Array.prototype.push.apply(joined, part);
					}
					out = new Uint8Array(joined);
				}
				else { out = take(Number(argument(info))); }
			}
			else if (major === 4)
			{
				out = [];
				if (open) { while (more()) { out.push(item()); } }
				else { for (n = length(info), i = 0; i < n; i++) { out.push(item()); } }
			}
			else if (major === 5)
			{
				out = { pairs: [] };
				if (open) { while (more()) { out.pairs.push([item(), item()]); } }
				else { for (n = length(info), i = 0; i < n; i++) { out.pairs.push([item(), item()]); } }
			}
			else if (major === 6)
			{
				var tag = Number(argument(info));
				out = item();
				/* Tags 2 and 3 carry big numbers as bytes. Every other tag is read through. */
				if ((tag === 2 || tag === 3) && out instanceof Uint8Array) { out = (tag === 2 ? big(out) : -BigInt(1) - big(out)); }
			}
			else { throw new Error('cbor: type'); }

			depth--;
			return out;
		}

		return item();
	}

	/* A CIP-30 balance is a Cardano value: lovelace alone, or [lovelace, { policy: { asset name: quantity } }]. */
	function readBalance(hex)
	{
		var value = decodeCbor(hexToBytes(hex));
		var coin = Array.isArray(value) ? value[0] : value;
		if (typeof coin !== 'bigint' || coin < BigInt(0)) { throw new Error('balance: coin'); }

		var tokens = [];
		var policies = (Array.isArray(value) && value[1] && value[1].pairs) || [];

		policies.forEach(function (policy)
		{
			if (!(policy[0] instanceof Uint8Array) || !policy[1] || !Array.isArray(policy[1].pairs)) { return; }

			policy[1].pairs.forEach(function (asset)
			{
				if (!(asset[0] instanceof Uint8Array) || typeof asset[1] !== 'bigint' || asset[1] <= BigInt(0)) { return; }
				tokens.push({ policy: toHex(policy[0]), name: toHex(asset[0]), quantity: asset[1] });
			});
		});

		return { lovelace: coin, tokens: tokens };
	}

	function grouped(n)
	{
		return n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
	}

	/* Lovelace to ADA: six decimal places on chain, shown to at least two. */
	function adaOf(lovelace)
	{
		var million = BigInt(1000000);
		var part = ('000000' + (lovelace % million).toString()).slice(-6).replace(/0{1,4}$/, '');
		return grouped(lovelace / million) + '.' + part;
	}

	/*
		A token's name is bytes. It is shown as text only when every byte is plain printable
		ASCII, so look-alike and invisible characters cannot dress one token up as another;
		anything else is shown as the bytes themselves. A CIP-67 label in front is dropped.
	*/
	function tokenName(hex)
	{
		var rest = hex.replace(/^(000643b0|000de140|0014df10|001bc280)/, '');
		var text = '';

		for (var i = 0; i < rest.length; i += 2)
		{
			var code = parseInt(rest.substr(i, 2), 16);
			if (code < 0x20 || code > 0x7e) { text = ''; break; }
			text += String.fromCharCode(code);
		}

		text = text.trim();
		return text ? { text: text, plain: true } : { text: rest, plain: false };
	}

	function shortHex(hex, head, tail)
	{
		return (hex.length > head + tail + 1) ? hex.slice(0, head) + '…' + hex.slice(-tail) : hex;
	}

	function assetsState(lead, text, again, asking)
	{
		el['wallet-assets'].classList.toggle('is-asking', Boolean(asking));
		el['assets-body'].innerHTML = [
			'<div class="slip-state">',
				'<p class="slip-lead">', esc(lead), '</p>',
				(text ? '<p>' + esc(text) + '</p>' : ''),
				(again ? '<button class="button" type="button" data-again>Ask again</button>' : ''),
			'</div>'
		].join('');
	}

	function showAssets(network, balance)
	{
		var tokens = balance.tokens.map(function (token)
		{
			var name = tokenName(token.name);
			return { name: name, policy: token.policy, quantity: token.quantity, key: (name.plain ? '0' : '1') + name.text.toLowerCase() };
		}).sort(function (a, b)
		{
			return a.key < b.key ? -1 : (a.key > b.key ? 1 : (a.policy < b.policy ? -1 : (a.policy > b.policy ? 1 : 0)));
		});

		var net = (Number(network) === 1 ? 'Mainnet' : (Number(network) === 0 && network !== null ? 'Testnet' : ''));
		var rows = tokens.slice(0, TOKEN_ROWS);
		var ada = adaOf(balance.lovelace);

		el['wallet-assets'].classList.remove('is-asking');
		el['assets-body'].innerHTML = [
			'<p class="sum-label">Balance', (net ? ' <span class="net">' + net + '</span>' : ''), '</p>',
			'<p class="sum-ada', (ada.length > 13 ? ' is-long' : ''), '">', esc(ada), ' <span>ADA</span></p>',
			'<p class="slip-note">Staking rewards you have not withdrawn are not included.</p>',
			'<div class="held">',
				(tokens.length
					? '<h3>Tokens <span>' + tokens.length + '</span></h3>'
						+ '<ul role="list">' + rows.map(function (token)
						{
							return [
								'<li>',
									'<span>',
										(token.name.text
											? '<b' + (token.name.plain ? '' : ' class="raw" title="' + esc(token.name.text) + '"') + '>'
												+ esc(token.name.plain ? token.name.text : shortHex(token.name.text, 16, 8)) + '</b>'
											: '<b class="raw">(no name)</b>'),
										'<code title="Policy ID ', esc(token.policy), '">', esc(shortHex(token.policy, 8, 6)), '</code>',
									'</span>',
									'<span class="qty">', esc(grouped(token.quantity)), '</span>',
								'</li>'
							].join('');
						}).join('') + '</ul>'
						+ (tokens.length > rows.length ? '<p class="slip-note">And ' + (tokens.length - rows.length) + ' more, not listed here.</p>' : '')
						+ '<p class="slip-note">Anyone can make a token with any name. The policy ID under each name is what tells two tokens apart. Amounts are the whole units recorded on chain, before any decimal places your wallet applies.</p>'
					: '<h3>Tokens</h3><p class="slip-note">No tokens besides ADA.</p>'),
			'</div>'
		].join('');
	}

	function askAssets()
	{
		var wallet = assets.wallet;
		if (!wallet) { return; }

		var ticket = ++assets.ticket;
		var caption = wallet.caption || wallet.name;
		var provider = providerOf(wallet);
		var connected = false;

		if (!provider)
		{
			assetsState(caption + ' is not answering in this browser.', 'Check that the extension is switched on, then ask again.', true);
			return;
		}

		assetsState('Asking ' + caption + ' to connect', 'Approve the request in the wallet’s own window. This page then reads the balance and nothing else.', false, true);

		Promise.resolve()
			.then(function () { return provider.enable(); })
			.then(function (api)
			{
				connected = true;
				if (ticket !== assets.ticket) { return null; }

				var network = Promise.resolve()
					.then(function () { return api.getNetworkId(); })
					.catch(function () { return null; });

				return Promise.all([network, api.getBalance()]);
			})
			.then(function (answers)
			{
				if (!answers || ticket !== assets.ticket) { return; }
				showAssets(answers[0], readBalance(answers[1]));
			})
			.catch(function ()
			{
				if (ticket !== assets.ticket) { return; }

				if (connected) { assetsState(caption + ' answered, but this page could not read its balance.', 'Nothing was changed in the wallet. You can ask again.', true); }
				else { assetsState(caption + ' did not connect.', 'The request was declined or closed, so there is nothing to show. Nothing was changed in the wallet.', true); }
			});
	}

	function openAssets(name)
	{
		var wallet = state.all.filter(function (w) { return w.name === name; })[0];
		var dialog = el['wallet-assets'];
		if (!wallet || !dialog) { return; }

		var url = safeUrl(wallet.url);

		assets.wallet = wallet;

		el['assets-head'].removeAttribute('style');
		cardVars(wallet).forEach(function (pair) { el['assets-head'].style.setProperty(pair[0], pair[1]); });
		el['assets-icon'].src = iconSrc(iconOf(wallet));
		el['assets-title'].textContent = wallet.caption || wallet.name;
		el['assets-host'].textContent = (url ? url.hostname.replace(/^www\./, '') : '');

		if (!dialog.open)
		{
			if (typeof dialog.showModal === 'function') { dialog.showModal(); }
			else { dialog.setAttribute('open', ''); }
		}

		askAssets();
	}

	/* Closing forgets the answer: any reply still on its way is ignored and the figures leave the page. */
	function forgetAssets()
	{
		var wallet = assets.wallet;

		assets.ticket++;
		assets.wallet = null;
		el['assets-body'].innerHTML = '';
		el['wallet-assets'].classList.remove('is-asking');

		var back = wallet && document.querySelector('#wallet-' + slugOf(wallet) + ' [data-assets]');
		if (back) { back.focus(); }
	}

	function closeAssets()
	{
		var dialog = el['wallet-assets'];

		if (typeof dialog.close === 'function') { dialog.close(); }   /* fires "close", which forgets */
		else
		{
			dialog.removeAttribute('open');
			forgetAssets();
		}
	}

	/* ---------- News ---------- */

	var MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
	var KINDS = { youtube: 'Video' };

	/* "24APR2024" -> { iso: "2024-04-24", text: "24 Apr 2024" } */
	function newsDate(value)
	{
		var match = /^(\d{1,2})([A-Za-z]{3})(\d{4})$/.exec(String(value || '').trim());
		var month = match ? MONTHS.indexOf(match[2].toUpperCase()) : -1;
		if (month === -1) { return { iso: '', text: String(value || '') }; }

		var day = ('0' + match[1]).slice(-2);
		var name = MONTHS[month].charAt(0) + MONTHS[month].slice(1).toLowerCase();

		return {
			iso: match[3] + '-' + ('0' + (month + 1)).slice(-2) + '-' + day,
			text: parseInt(match[1], 10) + ' ' + name + ' ' + match[3]
		};
	}

	function showNews(data)
	{
		var items = data && data.cardano && data.cardano.wallets && data.cardano.wallets.news && data.cardano.wallets.news.data;
		if (!Array.isArray(items)) { return; }

		var seen = {};

		el['wallet-news-view'].innerHTML = items.filter(function (item)
		{
			if (!item || typeof item !== 'object') { return false; }
			var key = [item.date, item.url, item.description].join('|');
			if (seen[key]) { return false; }
			seen[key] = true;
			return true;
		}).map(function (item)
		{
			var url = safeUrl(item.url);
			var date = newsDate(item.date);
			var kind = KINDS[String(item.type || '').toLowerCase()];
			var title = esc(item.description);

			return [
				'<li>',
					'<time', (date.iso ? ' datetime="' + esc(date.iso) + '"' : ''), '>', esc(date.text), '</time>',
					'<span>',
						(url ? '<a href="' + esc(url.href) + '" target="_blank" rel="noopener">' + title + '</a>' : title),
						(kind ? '<span class="kind">' + kind + '</span>' : ''),
					'</span>',
					'<span class="by">', esc(item.by), '</span>',
				'</li>'
			].join('');
		}).join('');
	}

	function loadNews()
	{
		if (embedded.news)
		{
			try { showNews(embedded.news); return; }
			catch (e) {}
		}

		getJSON(urls.news).then(showNews).catch(function ()
		{
			el['wallet-news-view'].innerHTML =
				'<li><span class="news-empty">The news didn\'t load. <a href="https://github.com/selfdriven-octo/cardano-wallets/blob/main/data/cardano-wallets-news.json" target="_blank" rel="noopener">Read it on GitHub</a>.</span></li>';
		});
	}

	/* ---------- Links into the page ----------
		#search-text:lace           fills the search box
		#experience:keep-it-simple  ticks "Keep it simple"
		#experience:dgov            ticks "dGov compatible"
		#network:midnight           ticks "Supports Midnight"
		#wallet-lace                jumps to one wallet's card
	*/
	function readHash()
	{
		var hash = '';
		try { hash = decodeURIComponent(window.location.hash.replace(/^#/, '')); }
		catch (e) { hash = window.location.hash.replace(/^#/, ''); }

		if (hash.indexOf('search-text:') === 0) { state.text = hash.slice(12).trim(); }

		if (hash.indexOf('experience:') === 0)
		{
			var experience = hash.slice(11).toLowerCase().replace(/\s+/g, '-');
			if (experience === 'keep-it-simple') { state.simple = true; }
			if (experience === 'dgov') { state.dgov = true; }
		}

		if (hash.indexOf('network:') === 0 && hash.slice(8).trim().toLowerCase() === 'midnight') { state.midnight = true; }
	}

	/* ---------- Events ---------- */

	el['wallet-tools'].addEventListener('submit', function (event) { event.preventDefault(); });

	el['wallet-search'].addEventListener('input', function ()
	{
		state.text = el['wallet-search'].value.trim();
		render();
	});

	[['filter-simple', 'simple'], ['filter-dgov', 'dgov'], ['filter-midnight', 'midnight'], ['filter-beta', 'beta']].forEach(function (pair)
	{
		el[pair[0]].addEventListener('change', function ()
		{
			state[pair[1]] = el[pair[0]].checked;
			render();
		});
	});

	el['wallet-clear'].addEventListener('click', function ()
	{
		state.text = '';
		state.simple = false;
		state.dgov = false;
		state.midnight = false;
		state.beta = false;
		syncControls();
		render();
		el['wallet-search'].focus();
	});

	el['wallet-include-beta'].addEventListener('click', function ()
	{
		state.beta = true;
		syncControls();
		render();
	});

	/* The wallet button on an installed wallet's card. The list is rebuilt on every render, so the click is caught on the list. */
	el['wallet-list'].addEventListener('click', function (event)
	{
		var button = event.target && event.target.closest ? event.target.closest('[data-assets]') : null;
		if (button) { openAssets(button.getAttribute('data-assets')); }
	});

	el['wallet-assets'].addEventListener('close', forgetAssets);

	el['wallet-assets'].addEventListener('click', function (event)
	{
		var target = event.target;
		if (!target || !target.closest) { return; }

		/* A click on the dialog itself is a click on the backdrop round it. */
		if (target === el['wallet-assets'] || target.closest('[data-close]')) { closeAssets(); }
		else if (target.closest('[data-again]')) { askAssets(); }
	});

	el['wallet-retry'].addEventListener('click', function ()
	{
		loadWallets();
		loadNews();
	});

	/* The fan holds as many cards as fit, so it is laid out again when the width changes. */
	var resizing = null;
	window.addEventListener('resize', function ()
	{
		clearTimeout(resizing);
		resizing = setTimeout(function ()
		{
			if (state.all.length) { layoutDeck(state.all.filter(function (wallet) { return matches(wallet, false); })); }
		}, 150);
	});

	/* "/" jumps to search, as on most directories. */
	document.addEventListener('keydown', function (event)
	{
		if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) { return; }

		var target = event.target;
		var typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
		if (typing) { return; }

		event.preventDefault();
		el['wallet-search'].focus();
	});

	el['news-suggest-toggle'].addEventListener('click', function ()
	{
		var open = el['news-suggest'].hidden;
		el['news-suggest'].hidden = !open;
		el['news-suggest-toggle'].setAttribute('aria-expanded', String(open));
	});

	/* Theme: follows the device until the button is used, then remembers the choice. */
	function currentTheme()
	{
		var chosen = document.documentElement.getAttribute('data-theme');
		if (chosen === 'light' || chosen === 'dark') { return chosen; }
		return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
	}

	function labelTheme()
	{
		el['theme-toggle'].setAttribute('aria-label', currentTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
	}

	el['theme-toggle'].addEventListener('click', function ()
	{
		var next = (currentTheme() === 'dark' ? 'light' : 'dark');
		document.documentElement.setAttribute('data-theme', next);
		try { window.localStorage.setItem('cardano-wallets-theme', next); } catch (e) {}
		labelTheme();
	});

	if (window.matchMedia)
	{
		var scheme = window.matchMedia('(prefers-color-scheme: dark)');
		if (scheme.addEventListener) { scheme.addEventListener('change', labelTheme); }
	}

	/* ---------- Start ---------- */

	readHash();
	syncControls();
	labelTheme();
	loadWallets();
	loadNews();
})();
