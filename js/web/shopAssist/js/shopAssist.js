/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
 */

FH.proxy.addHandler('ItemStoreService', 'getStore', (data, postData) => {
	shopAssist.slots = data.responseData.slots;
	shopAssist.storeId = data.responseData.id;
	shopAssist.unlockProgress = Object.assign({},...data.responseData.unlockConditionsProgress.map(x=>({[x.type+"#"+(x.subtype||x.context)]:x.amount})));
	shopAssist.alertsTriggered = {};
	shopAssist.checkAlerts();
	shopAssist.alertsTriggered = {};
	shopAssist.refreshAt = data.responseData.refresh?.refreshAt || null;
	
    if ($('#shopAssist-Btn').hasClass('hud-btn-red')) {
        $('#shopAssist-Btn').removeClass('hud-btn-red');
        $('#shopAssist-Btn-closed').remove();
    }

	if (($('#shopAssist').length === 0) && !Settings.GetSetting('ShowShopAssist')) return;
	shopAssist.Show();
});

FH.proxy.addHandler('ItemStoreService', 'purchaseSlot', async (data, postData) => {
	let slot = data.responseData.slot;
	let i = shopAssist.slots.findIndex(x=>x.slotId === slot.slotId);
	// response holds the costs of the next purchase for increasingCosts, so the costs paid come from the slot before the purchase
	let paidSlot = shopAssist.slots[i] || slot;
	// requestData: [shopId, slotId, amount]
	let amount = postData?.find(x => x.requestMethod === "purchaseSlot" && x.requestData?.[1] === slot.slotId)?.requestData?.[2] || 1;
	let entry = {
		date: new Date(),
		shopId: data.responseData.id,
		shopName: shopAssist.shopMeta?.[data.responseData.id]?.name || data.responseData.id,
		slotId: slot.slotId,
		reward: {id: slot.reward.id, name: slot.reward.name, amount: slot.reward.amount || 1},
		amount: amount,
		costs: Object.fromEntries(Object.entries(paidSlot.baseCost?.resources || {}).map(([res, cost]) => [res, amount * Math.ceil(cost*(1-(paidSlot.discount||0)))]))
	};

	shopAssist.slots[i] = slot;
	let planned = shopAssist.amounts[entry.shopId]?.[slot.slotId];
	if (planned !== undefined) {
		shopAssist.amounts[entry.shopId][slot.slotId] = Math.max(planned - amount, 0);
		FH.Storage.setItem("shopAssist.amounts", JSON.stringify(shopAssist.amounts));
	}
	if ($('#shopAssist').length > 0) shopAssist.Show();

	await IndexDB.getDB();
	await IndexDB.db.shopLog.add(entry);
	if ($('#shopLog').length > 0) ShopLog.BuildContent();
});

FH.proxy.addHandler('ItemStoreService', 'refreshStore', (data, postData) => {
	shopAssist.slots = data.responseData.slots;
	shopAssist.storeId = data.responseData.id;
	shopAssist.refreshAt = data.responseData.refresh?.refreshAt || shopAssist.refreshAt;
	shopAssist.unlockProgress = Object.assign(shopAssist.unlockProgress,...data.responseData.unlockConditionsProgress.map(x=>({[x.type+"#"+(x.subtype||x.context)]:x.amount})));
	
    if ($('#shopAssist').length === 0) return;
	shopAssist.Show();
});

FH.proxy.addHandler('ItemStoreService', 'getConfigs', (data, postData) => {
	shopAssist.shopMeta = Object.assign({},...data.responseData.map(x=>({[x.id]:x})));
	// cleanup old shop favourites data
	let cleaned = false
	for (let x of Object.keys(shopAssist.favourites)) {
		if (!shopAssist.shopMeta?.[x]) {
			delete shopAssist.favourites[x];
			cleaned = true;
		}
	}
	if (cleaned) FH.Storage.setItem("shopAssist.favourites",JSON.stringify(shopAssist.favourites));
	for (let list of ["hidden", "amounts"]) {
		shopAssist[list] = Object.fromEntries(Object.entries(shopAssist[list]).filter(([shopId]) => shopAssist.shopMeta[shopId]));
		FH.Storage.setItem(`shopAssist.${list}`, JSON.stringify(shopAssist[list]));
	}
	// cleanup old shop alerts data
	cleaned = false;
	for (let key of Object.keys(shopAssist.alerts)) {
		let shopId = key.split("#")[0];
		if (!shopAssist.shopMeta?.[shopId]) {
			delete shopAssist.alerts[key];
			cleaned = true;
		}
	}
	if (cleaned) FH.Storage.setItem("shopAssist.alerts",JSON.stringify(shopAssist.alerts));
	FH.Storage.setItem("shopAssist.shopMeta",JSON.stringify(shopAssist.shopMeta));
});

FH.proxy.addHandler("ItemStoreService","updateUnlockConditions", (data, postData) => {
	for (let shop of data.responseData) {
		if (shop.id != shopAssist.storeId) continue;
		for (let cond of shop.unlockConditionsProgress) {
			shopAssist.unlockProgress[cond.type + "#" + (cond.subtype||cond.context)] += cond.amount;
		}
	}
	if ($('#shopAssist').length === 0) return;
	shopAssist.timeout = setTimeout(shopAssist.Show,100);
});

FH.proxy.addCustomHandler('InventoryUpdated', () => {
	shopAssist.updateDialog();
});

FH.proxy.addCustomHandler('ActiveMapUpdated', () => {
	$('#shopAssist').remove();
});

FH.proxy.addCustomHandler('ResourcesUpdated', () => {
	shopAssist.checkAlerts();
	shopAssist.updateDialog();
});


let shopAssist = {
	slots: null,
	storeId:null,
	alertsTriggered: {},
	shopMeta:JSON.parse(FH.Storage.getItem("shopAssist.shopMeta")||"{}"),
	favourites: JSON.parse(FH.Storage.getItem("shopAssist.favourites")||"{}"),
	unlockedOnly: JSON.parse(FH.Storage.getItem("shopAssist.unlockedOnly")||"false"),
	hidden: JSON.parse(FH.Storage.getItem("shopAssist.hidden")||"{}"),
	amounts: JSON.parse(FH.Storage.getItem("shopAssist.amounts")||"{}"),
	showFragments: JSON.parse(FH.Storage.getItem("shopAssist.showFragments")||"false"),
	saleOnly: false,
	showHidden: false,
	search: "",
	refreshAt: null,
	shownStoreId: null,
	dragging: false,
	redrawPending: false,
	currencyfilter:{},
	alerts: JSON.parse(FH.Storage.getItem("shopAssist.alerts")||"{}"),
	timeout: null,
	// In % of the first price, see getUpcomingPrices
	priceSteps: [100, 105, 110, 115, 120, 130, 140, 150, 160, 170, 180, 190, 200, 220, 240, 260, 280, 300, 320, 340],
	// By the reward's subType or type
	firstPrices: {premium: 4000, strategy_points: 1000, good: 1000},
    /**
     * Shows a User Box with the current production stats
     *
     * @constructor
     */
    Show: () => {
		clearTimeout(shopAssist.timeout);
		shopAssist.timeout = null;

        if ($('#shopAssist').length === 0) {
			FH.HTML.AddCssFile('shopAssist');
			FH.HTML.AddCssFile('allyskills');
        
			FH.HTML.Box({
				id: 'shopAssist',
				title: `${FH.t('Boxes.ShopAssist.Title')}<span id="shopAssistShopName"></span>`,
				auto_close: true,
				dragdrop: true,
				minimize: true,
				resize : true,
				settings: shopAssist.ShowSettings,
				popout: true,
			});
			shopAssist.dragging = false;

			let on = (events, selector, handler) => FH.HTML.on('shopAssist', events, selector, handler);
			let slotOf = (element) => shopAssist.slots.find(slot => slot.slotId === element.closest('tr').dataset.id);

			on("change", "#shopAssistUnlock", (e) => {
				shopAssist.unlockedOnly = e.currentTarget.checked;
				FH.Storage.setItem("shopAssist.unlockedOnly", JSON.stringify(shopAssist.unlockedOnly));
				shopAssist.updateDialog();
			});
			on("change", "#shopAssistSale", (e) => {
				shopAssist.saleOnly = e.currentTarget.checked;
				shopAssist.updateDialog();
			});
			on("change", "#shopAssistHidden", (e) => {
				shopAssist.showHidden = e.currentTarget.checked;
				shopAssist.updateDialog();
			});
			on("input", "#shopAssistSearch", (e) => {
				shopAssist.search = e.currentTarget.value.trim().toLowerCase();
				shopAssist.updateDialog();
			});
			on("click", "#shopAssistRateBuildings", () => Productions.addAdditionalBuildings(shopAssist.getAllBuildingIds()));
			on("click", "#openShopLog", () => ShopLog.Show());
			on("click", ".shopResource", (e) => {
				let res = e.currentTarget.dataset.currency;
				shopAssist.currencyfilter[res] = !shopAssist.currencyfilter[res];
				shopAssist.updateDialog();
			});
			on("click", ".shopFavourite", (e) => {
				let id = slotOf(e.currentTarget).slotId;
				shopAssist.setMark("favourites", id, !shopAssist.isMarked("favourites", id));
				shopAssist.setMark("hidden", id, false);
				shopAssist.updateDialog();
			});
			on("click", ".shopHide", (e) => {
				let id = slotOf(e.currentTarget).slotId;
				shopAssist.setMark("hidden", id, !shopAssist.isMarked("hidden", id));
				shopAssist.setMark("favourites", id, false);
				shopAssist.updateDialog();
			});
			on("click", ".shopAlert", (e) => {
				let slot = slotOf(e.currentTarget);
				let key = `${shopAssist.storeId}#${slot.slotId}`;
				if (shopAssist.alerts[key]) {
					delete shopAssist.alerts[key];
				} else {
					shopAssist.alerts[key] = structuredClone(slot);
				}
				FH.Storage.setItem("shopAssist.alerts", JSON.stringify(shopAssist.alerts));
				shopAssist.updateDialog();
			});
			on("change", ".shopAmount", (e) => {
				let slot = slotOf(e.currentTarget);
				let amount = Number(e.currentTarget.value);
				e.currentTarget.blur();
				shopAssist.setAmount(slot, amount);
			});
			on("keydown", ".shopAmount", (e) => {
				if (e.key === "Enter") e.currentTarget.blur();
			});
			on("focusout pointerleave", ".shopAmount, .helperTT", () => {
				if (shopAssist.redrawPending) setTimeout(shopAssist.updateDialog, 0);
			});
			on("click", ".shopAmountAll", (e) => {
				let slot = slotOf(e.currentTarget);
				shopAssist.setAmount(slot, shopAssist.getDefaultAmount(slot));
			});
			on("click", ".shopAmountKit", (e) => {
				let slot = slotOf(e.currentTarget);
				let {requiredAmount, amount} = slot.reward;
				let fragments = shopAssist.getStock(slot.reward).fragments || 0;
				shopAssist.setAmount(slot, Math.ceil((requiredAmount - fragments % requiredAmount) / amount));
			});
		}
		
		shopAssist.updateDialog();
    },
	
	updateDialog: () => {
		if ($('#shopAssist').length === 0 || !shopAssist.slots) return;

		// A redraw would throw away the number being typed or the row being dragged, and leave an open tooltip on the screen
		if (shopAssist.dragging || document.querySelector('.shopAssistTable .shopAmount:focus, .shopAssistTable .helperTT:hover')) {
			shopAssist.redrawPending = true;
			return;
		}
		shopAssist.redrawPending = false;

		let {name: shopName, resources = [], categories = []} = shopAssist.shopMeta[shopAssist.storeId] || {};
		let hasLocks = shopAssist.slots.some(slot => slot.unlockConditions?.length > 0);

		if ($('.shopAssistTable').length === 0 || shopAssist.shownStoreId !== shopAssist.storeId) {
			shopAssist.shownStoreId = shopAssist.storeId;
			shopAssist.search = "";
			shopAssist.currencyfilter = Object.fromEntries(resources.map(res => [res, shopAssist.currencyfilter[res] ?? true]));

			$('#shopAssistShopName').text(shopName ? ` - ${shopName}` : "");
			$('#shopAssistBody').html(`<div class="flex between itemscenter gap5 p5 dark-bg">
				<div class="flex start itemscenter gap5">
					<input type="search" id="shopAssistSearch" placeholder="${FH.t('General.Search')}">
					<button id="shopAssistRateBuildings" class="btn btn-slim" title="${FH.t('Boxes.ShopAssist.RateBuildingsDesc')}">${FH.t('Boxes.ShopAssist.RateBuildings')}</button>
					<button id="openShopLog" class="btn btn-slim">${FH.t('Boxes.ShopLog.Title')}</button>
					<label class="clickable"><input type="checkbox" id="shopAssistSale"> ${FH.t('Boxes.ShopAssist.onlySale')} <span class="shopCount"></span></label>
					<label class="clickable" ${hasLocks ? "" : "hidden"}><input type="checkbox" id="shopAssistUnlock"> ${FH.t('Boxes.ShopAssist.onlyUnlocked')}</label>
					<label class="clickable"><input type="checkbox" id="shopAssistHidden"> ${FH.t('Boxes.ShopAssist.Hidden')} <span class="shopCount"></span></label>
				</div>
				<div class="flex itemscenter gap5">
					${resources.map(res => `<span class="shopResource clickable" title="${FH.t('Boxes.ShopAssist.filterCurrency')}" data-currency="${res}"><b></b>${srcLinks.icons(res)}</span>`).join("")}
				</div>
			</div>
			<div class="shopAssistScroll">
				<table id="shopAssistListTable" class="shopAssistTable foe-table">
					<thead>
						<tr class="sorter-header subsort">
							<th data-type="shopAssistList">${FH.t('Boxes.ShopAssist.ShoppingList')}</th>
							<th class="is-number" data-type="shopAssistList">${FH.t('Boxes.ShopLog.Amount')}</th>
							<th class="is-number text-right" data-type="shopAssistList">${FH.t('Boxes.ShopAssist.Costs')}</th>
							<th class="no-sort text-right">${FH.t('General.Total')}</th>
							${hasLocks ? `<th class="no-sort">🔒</th>` : ""}
							<th class="is-number text-right" data-type="shopAssistList"><img src="${FH.extUrl}js/web/x_img/inventory.png" alt="" title="${FH.t('Boxes.Kits.InStock')}"></th>
							<th class="is-number text-right" data-type="shopAssistList">${FH.t('Boxes.ShopAssist.Left')}</th>
							<th class="is-number text-right" data-type="shopAssistList">${FH.t('Boxes.ShopAssist.Price')}</th>
						</tr>
					</thead>
					<tbody class="shopAssistList"></tbody>
					<tbody id="shopAssistSummary"></tbody>
				</table>
				<table id="shopAssistOffersTable" class="shopAssistTable foe-table">
					<thead>
						<tr class="sorter-header subsort">
							<th data-type="shopAssistRows">${FH.t('Boxes.ShopAssist.Item')}</th>
							${hasLocks ? `<th class="no-sort">🔒</th>` : ""}
							<th class="is-number text-right" data-type="shopAssistRows"><img src="${FH.extUrl}js/web/x_img/inventory.png" alt="" title="${FH.t('Boxes.Kits.InStock')}"></th>
							<th class="is-number text-right" data-type="shopAssistRows">${FH.t('Boxes.ShopAssist.Left')}</th>
							<th class="is-number text-right" data-type="shopAssistRows">${FH.t('Boxes.ShopAssist.Price')}</th>
						</tr>
					</thead>
					<tbody class="shopAssistRows"></tbody>
				</table>
			</div>`);

			// third click on a header ends the sorting
			$('.shopAssistTable').on('click', 'tr.sorter-header th', (e) => {
				let header = $(e.currentTarget);
				if (!e.originalEvent || !header.hasClass(header.hasClass('is-number') ? 'ascending' : 'descending')) return;
				e.stopImmediatePropagation();
				header.removeClass('ascending descending');
				shopAssist.updateDialog();
			}).tableSorter();

			new Sortable(document.querySelector('.shopAssistList'), {
				handle: '.shopGrip',
				draggable: 'tr',
				animation: 160,
				forceFallback: true,
				ghostClass: 'shopDropPlace',
				fallbackClass: 'shopDragRow',
				// The floating copy is taken out of the table, so its cells need the widths they had in there
				onChoose: (e) => [...e.item.cells].map(cell => [cell, cell.getBoundingClientRect().width]).forEach(([cell, width]) => cell.style.width = `${width}px`),
				onUnchoose: (e) => [...e.item.cells].forEach(cell => cell.style.width = ""),
				onStart: () => shopAssist.dragging = true,
				onEnd: () => {
					shopAssist.dragging = false;
					// The own order is the order of the keys; favourites that a filter leaves out keep their places
					let shownIds = [...document.querySelectorAll('.shopAssistList tr')].map(row => row.dataset.id);
					let ids = Object.keys(shopAssist.favourites[shopAssist.storeId]);
					let shown = new Set(shownIds);
					shopAssist.favourites[shopAssist.storeId] = Object.fromEntries(ids.map(id => [shown.has(id) ? shownIds.shift() : id, true]));
					FH.Storage.setItem("shopAssist.favourites", JSON.stringify(shopAssist.favourites));
					shopAssist.updateDialog();
				}
			});
		}

		for (let slot of shopAssist.slots) {
			let key = `${shopAssist.storeId}#${slot.slotId}`;
			if (shopAssist.alerts[key]) shopAssist.alerts[key] = structuredClone(slot);
		}
		FH.Storage.setItem("shopAssist.alerts", JSON.stringify(shopAssist.alerts));

		// Favourites in their own order, then the shop's categories (sold out offers last in each), then the hidden offers
		let favouriteIds = Object.keys(shopAssist.favourites[shopAssist.storeId] || {});
		let entries = shopAssist.slots.filter(slot => {
			if (shopAssist.isMarked("hidden", slot.slotId) && !shopAssist.showHidden) return false;
			if (shopAssist.saleOnly && !slot.discount) return false;
			if (shopAssist.unlockedOnly && shopAssist.getLocks(slot).length > 0) return false;
			let currencies = Object.keys(slot.baseCost?.resources || {});
			if (currencies.length > 0 && currencies.every(res => shopAssist.currencyfilter[res] === false)) return false;
			return slot.reward.name.toLowerCase().includes(shopAssist.search);
		}).map((slot, index) => {
			if (shopAssist.isMarked("favourites", slot.slotId)) return {slot, group: -1, position: favouriteIds.indexOf(slot.slotId)};
			let group = categories.findIndex(category => category.id === slot.categoryId);
			if (group === -1) group = categories.length;
			if (shopAssist.isMarked("hidden", slot.slotId)) group = Infinity;
			return {slot, group, position: index + (shopAssist.getRemaining(slot) === 0 ? shopAssist.slots.length : 0)};
		}).sort((a, b) => a.group === b.group ? a.position - b.position : a.group - b.group);

		let showGroups = new Set(entries.map(entry => entry.group)).size > 1;
		let offerColumns = hasLocks ? 5 : 4;
		let spent = Object.fromEntries(resources.map(res => [res, 0]));
		let restocks = 0;
		let filteredOut = favouriteIds.filter(id => shopAssist.slots.some(slot => slot.slotId === id)).length;
		let lastGroup = null;
		let listRows = "";
		let rows = "";

		for (let {slot, group} of entries) {
			if (group === -1) {
				let amount = Math.min(shopAssist.amounts[shopAssist.storeId]?.[slot.slotId] ?? shopAssist.getDefaultAmount(slot), shopAssist.getAmountLimit(slot));
				filteredOut--;
				restocks = Math.max(restocks, shopAssist.getRestocks(slot, amount));
				for (let [res, cost] of shopAssist.getCosts(slot, amount)) spent[res] = (spent[res] || 0) + cost;
				listRows += shopAssist.getRow(slot, amount, spent, hasLocks);
				continue;
			}
			if (showGroups && group !== lastGroup) {
				let title = group === Infinity ? FH.t('Boxes.ShopAssist.Hidden') : categories[group]?.headline || FH.t('Boxes.CityMap.generic_building');
				rows += `<tr class="shopGroup no-hover"><td colspan="${offerColumns}">${title}</td></tr>`;
				lastGroup = group;
			}
			rows += shopAssist.getRow(slot, 0, spent, hasLocks);
		}

		let summary = Object.entries(spent).map(([res, required]) => {
			let difference = (FH.RessourceStock[res] || 0) - required;
			return `<span>
				${FH.t('Boxes.Technologies.DescRequired')} <b>${FH.HTML.Format(required)}</b>${srcLinks.icons(res)}
				<span class="${difference < 0 ? "text-danger" : "text-success"}">(<b>${difference < 0 ? "-" : "+"}${FH.HTML.Format(Math.abs(difference))}</b>)</span>
			</span>`;
		});
		if (restocks > 0) summary.push(`<span class="shopRestocks">↻ ${FH.helper.str.Replacer(FH.t('Boxes.ShopAssist.RestocksNeeded'), {count: restocks})}</span>`);
		if (filteredOut > 0) summary.push(`<span>${FH.helper.str.Replacer(FH.t('Boxes.ShopAssist.FilteredOut'), {count: filteredOut})}</span>`);

		$('.shopAssistList').html(listRows);
		$('#shopAssistSummary').html(`<tr class="no-hover"><td colspan="${offerColumns + 3}"><div class="shopSummary flex">${summary.join("")}</div></td></tr>`);
		$('#shopAssistListTable').prop("hidden", !listRows);
		$('.shopAssistRows').html(rows || `<tr><td colspan="${offerColumns}" class="text-center">${FH.t('Boxes.FPCollector.NoEntriesFound')}</td></tr>`);
		$('#shopAssistOffersTable').prop("hidden", !rows && !!listRows);
		// A click on a sorted header reverses its direction, so swap it first to get the same sorting again
		$('.shopAssistTable th').filter('.ascending, .descending').toggleClass('ascending descending').trigger('click');

		let listed = shopAssist.slots.filter(slot => !shopAssist.isMarked("hidden", slot.slotId));
		let hiddenCount = shopAssist.slots.length - listed.length;
		$('#shopAssistUnlock').prop("checked", shopAssist.unlockedOnly);
		$('#shopAssistSale').prop("checked", shopAssist.saleOnly).siblings('.shopCount').text(`(${listed.filter(slot => slot.discount > 0).length})`);
		$('#shopAssistHidden').prop("checked", shopAssist.showHidden).siblings('.shopCount').text(`(${hiddenCount})`);
		$('#shopAssistHidden').parent().prop("hidden", hiddenCount === 0 && !shopAssist.showHidden);

		for (let resource of document.querySelectorAll('#shopAssistBody .shopResource')) {
			let res = resource.dataset.currency;
			resource.classList.toggle("active", shopAssist.currencyfilter[res]);
			resource.querySelector('b').textContent = FH.HTML.Format(FH.RessourceStock[res] || 0);
		}
	},

	isMarked: (list, slotId) => !!shopAssist[list][shopAssist.storeId]?.[slotId],

	setMark: (list, slotId, marked) => {
		let marks = shopAssist[list][shopAssist.storeId] ??= {};
		if (marked) {
			marks[slotId] = true;
		} else {
			delete marks[slotId];
		}
		FH.Storage.setItem(`shopAssist.${list}`, JSON.stringify(shopAssist[list]));
	},

	getRemaining: (slot) => slot.purchaseLimit?.maxPurchases ? slot.purchaseLimit.remainingPurchases || 0 : Infinity,

	isIncreasing: (slot) => slot.flag?.value === "increasingCosts",

	/* The server only sends the next price of an offer that gets more expensive with each purchase. All of them rise by the same percentages of
	 *   their first price and stay at the last one. Returns the prices from the next one on, or null if the next one doesn't fit that pattern.
	 */
	getUpcomingPrices: (slot, price) => {
		if (!shopAssist.isIncreasing(slot)) return [price];
		let firstPrice = shopAssist.firstPrices[slot.reward.subType] || shopAssist.firstPrices[slot.reward.type];
		let prices = shopAssist.priceSteps.map(percent => firstPrice * percent / 100);
		let next = prices.indexOf(price);
		return next === -1 ? null : prices.slice(next);
	},

	// [resource, prices] for each resource, the last price is valid for all further purchases
	getPrices: (slot) => Object.entries(slot.baseCost?.resources || {}).map(([res, price]) => {
		let prices = shopAssist.getUpcomingPrices(slot, price) || [price];
		return [res, prices.map(basePrice => Math.ceil(basePrice * (1 - (slot.discount || 0))))];
	}),

	getDefaultAmount: (slot) => {
		let remaining = shopAssist.getRemaining(slot);
		return remaining === Infinity || shopAssist.isIncreasing(slot) ? Math.min(remaining, 1) : remaining;
	},

	getAmountLimit: (slot) => {
		let hasUnknownPrices = Object.values(slot.baseCost?.resources || {}).some(price => !shopAssist.getUpcomingPrices(slot, price));
		if (hasUnknownPrices) return Math.min(shopAssist.getRemaining(slot), 1);
		return shopAssist.refreshAt ? Infinity : shopAssist.getRemaining(slot);
	},

	setAmount: (slot, amount) => {
		let amounts = shopAssist.amounts[shopAssist.storeId] ??= {};
		amount = Math.min(Math.max(Math.floor(amount) || 0, 0), shopAssist.getAmountLimit(slot));
		if (amount === shopAssist.getDefaultAmount(slot)) {
			delete amounts[slot.slotId];
		} else {
			amounts[slot.slotId] = amount;
		}
		FH.Storage.setItem("shopAssist.amounts", JSON.stringify(shopAssist.amounts));
		shopAssist.updateDialog();
	},

	getRestocks: (slot, amount) => {
		let remaining = shopAssist.getRemaining(slot);
		return remaining === Infinity ? 0 : Math.max(Math.ceil((amount - remaining) / slot.purchaseLimit.maxPurchases), 0);
	},

	getCosts: (slot, amount = 1) => shopAssist.getPrices(slot).map(([res, prices]) => {
		let costs = prices.slice(0, amount).reduce((sum, price) => sum + price, 0);
		return [res, costs + Math.max(amount - prices.length, 0) * prices.at(-1)];
	}),

	getName: (reward) => reward.subType === "fragment" ? reward.assembledReward.name : reward.name,

	getLocks: (slot) => {
		let locks = [];
		for (let condition of slot.unlockConditions || []) {
			let progress = (key) => shopAssist.unlockProgress?.[`${condition.type}#${key}`] || 0;
			if (condition.type === "resource_spend") {
				for (let [res, amount] of Object.entries(condition.resourcesVO?.resources || {}))
					locks.push({progress: progress(res), amount, icon: srcLinks.icons(res)});
			} else if (condition.type === "grand_prize_progress") {
				locks.push({progress: progress(condition.context), amount: condition.amount, icon: srcLinks.regEx(RegExp(`store.*?${condition.context.replace("_event", "")}.*?grand_prize`))});
			} else if (condition.type === "rarity") {
				locks.push({
					progress: progress(condition.rarityPurchase.rarity.value),
					amount: condition.rarityPurchase.amount,
					icon: `<img src="${srcLinks.get("/item_store/store_shared/item_store_rarity_icon_common.png", true)}" alt="">`
				});
			}
		}
		return locks.filter(lock => lock.progress < lock.amount);
	},

	getImage: (reward) => {
		if (reward.subType === "fragment") reward = reward.assembledReward;
		let icon = reward.iconAssetName || reward.subType;
		if (!icon) return "";
		if (reward.type === "ally") return srcLinks.get(`/historical_allies/portraits/historical_allies_portrait_ally_${icon}.png`, true, true);
		if (FH.Main.PlayerPortraits[icon]) return srcLinks.GetPortrait(icon);

		let link = srcLinks.getReward(icon);
		return link.includes("antiquedealer_flag") ? "" : link;
	},

	formatStock: (slot, stock, buys) => {
		let {reward} = slot;
		let format = (number) => number.toLocaleString(FH.t('Local'));

		if (reward.subType !== "fragment") return format(stock.stock + buys * (reward.amount || 1));

		let fragments = (stock.fragments || 0) + buys * reward.amount;
		if (shopAssist.showFragments) return `${format(stock.stock)} + ${format(fragments)}/${format(reward.requiredAmount)}`;
		return format(Math.floor((stock.stock * reward.requiredAmount + fragments) * 100 / reward.requiredAmount) / 100);
	},

	getRow: (slot, amount, spent, hasLocks) => {
		let {reward} = slot;
		let isFavourite = shopAssist.isMarked("favourites", slot.slotId);
		let isHidden = shopAssist.isMarked("hidden", slot.slotId);
		let hasAlert = !!shopAssist.alerts[`${shopAssist.storeId}#${slot.slotId}`];
		let isFragment = reward.subType === "fragment";
		let remaining = shopAssist.getRemaining(slot);
		let locks = shopAssist.getLocks(slot);
		let restocks = isFavourite ? shopAssist.getRestocks(slot, amount) : 0;
		let costs = shopAssist.getCosts(slot);
		let inStock = (res) => FH.RessourceStock[res] || 0;
		let canBuy = remaining > 0 && locks.length === 0 && costs.every(([res, cost]) => inStock(res) >= cost);
		let maxBuys = Math.min(shopAssist.getAmountLimit(slot), remaining, ...shopAssist.getPrices(slot).map(([res, prices]) => {
			let budget = inStock(res);
			let count = 0;
			while (count < prices.length && budget >= prices[count]) budget -= prices[count++];
			return count < prices.length ? count : count + Math.floor(budget / prices.at(-1));
		}));

		let classes = [
			isFavourite ? "isShopFavourite" : "",
			isHidden ? "isShopHidden" : "",
			slot.discount > 0 ? "onSale" : "",
			remaining === 0 ? "soldOut" : ""
		].join(" ");

		let buildingIds = shopAssist.getBuildingIds(reward);
		let ally = isFragment ? reward.assembledReward : reward;
		let tooltip = "";
		if (buildingIds.length > 0) {
			tooltip = `data-callback_tt="shopAssistSingle" data-ids="${buildingIds}"`;
		} else if (ally.type === "ally") {
			tooltip = `data-callback_tt="shopAssistAlly" data-slotid="${slot.slotId}"`;
		}
		let image = shopAssist.getImage(reward);
		let hasRarity = (slot.rarity?.value || "none") !== "none";

		let stock = shopAssist.getStock(reward);
		let stockText = stock.stock || "";
		let stockTitle = "";
		if (typeof stock.stock === "number" && reward.type !== "good") {
			stockText = shopAssist.formatStock(slot, stock, 0);
			if (amount > 0) stockText += ` <span class="text-success">→ ${shopAssist.formatStock(slot, stock, amount)}</span>`;
			if (isFragment) stockTitle = `${FH.HTML.Format(stock.stock)} + ${FH.HTML.Format(stock.fragments || 0)}/${FH.HTML.Format(reward.requiredAmount)} ${FH.t('General.Fragments')}`;
		}

		let listCells = "";
		if (isFavourite) {
			let total = costs.map(([res]) => {
				let missing = spent[res] - inStock(res);
				return `<div class="${missing > 0 ? "text-danger" : "text-success"}" title="${missing > 0 ? `${FH.t('Boxes.ShopAssist.Missing')}: ${FH.HTML.Format(missing)}` : ""}">${FH.HTML.Format(spent[res])}${srcLinks.icons(res)}</div>`;
			});
			let amountCosts = shopAssist.getCosts(slot, amount);
			listCells = `<td data-number="${amount}">
					<input type="number" class="shopAmount" min="0" value="${amount}">
					<button class="btn btn-slim shopAmountAll">${FH.t('Boxes.HiddenRewards.CountAll')}</button>
					${isFragment ? `<button class="btn btn-slim shopAmountKit" title="${FH.t('Boxes.ShopAssist.CompleteKit')}">${srcLinks.icons("icon_tooltip_fragment")}</button>` : ""}
					${restocks > 0 ? `<span class="shopRestocks" title="${FH.helper.str.Replacer(FH.t('Boxes.ShopAssist.RestocksNeeded'), {count: restocks})}">↻${restocks}</span>` : ""}
				</td>
				<td class="text-right" data-number="${amountCosts[0]?.[1] || 0}">${amountCosts.map(([res, cost]) => `<div>${FH.HTML.Format(cost)}${srcLinks.icons(res)}</div>`).join("")}</td>
				<td class="shopTotal text-right text-bold">${total.join("")}</td>`;
		}

		return `<tr class="${classes}" data-id="${slot.slotId}">
			<td class="shopName" data-text="${FH.helper.str.cleanup(shopAssist.getName(reward))}">
				<div class="itemName flex-between">
				<div>${isFavourite ? `<span class="shopGrip">⠿</span>` : ""}
				<span class="shopFavourite clickable" title="${FH.t(isFavourite ? 'Boxes.ShopAssist.ShoppingListRemove' : 'Boxes.ShopAssist.ShoppingListAdd')}"><img src="${FH.extUrl}images/hud/list.png" alt=""></span>
				<span class="shopAlert clickable ${hasAlert ? "alertActive" : ""}" title="${FH.t(hasAlert ? 'Boxes.GuildFights.DeleteAlert' : 'Boxes.GuildFights.SetAlert')}"><img src="${FH.extUrl}images/menu/alerts.png" alt=""></span>
				<span class="shopImage ${tooltip ? "helperTT" : ""}" ${tooltip}>${image ? `<img src="${image}" alt="">` : ""}</span>
				${hasRarity ? `<img src="${srcLinks.get(`/item_store/store_shared/item_store_rarity_icon_${slot.rarity.value}.png`, true, true)}" alt="">` : ""}
				${reward.target ? srcLinks.icons(`booster_target_${reward.target}`) : ""}
				<span class="shopItemName" title="${FH.HTML.escapeHtml(reward.name)}">${FH.HTML.escapeHtml(shopAssist.getName(reward))}</span>
				${isFragment ? `<small>${FH.HTML.Format(reward.amount)}${srcLinks.icons("icon_tooltip_fragment")}</small>` : ""}
				${slot.discount > 0 ? `<b class="shopSale">-${Math.round(slot.discount * 100)}%</b>` : ""}</div>
				<img class="shopHide clickable" title="${FH.t(isHidden ? 'Boxes.ShopAssist.Hidden' : 'Boxes.ProductionsRating.Hide')}" src="${FH.extUrl}images/hud/open-eye.png" />
				</div>
			</td>
			${listCells}
			${hasLocks ? `<td class="${locks.length > 0 ? "locked" : ""}">${locks.map(lock => `<div class="text-right">${FH.HTML.Format(lock.progress)}/${FH.HTML.Format(lock.amount)}${lock.icon}</div>`).join("")}</td>` : ""}
			<td class="text-right" data-number="${(Number(stock.stock) || 0) + (stock.fragments || 0) / (reward.requiredAmount || 1)}" title="${stockTitle}">${stockText}</td>
			<td class="text-right" data-number="${remaining}">${remaining === Infinity ? "∞" : FH.HTML.Format(remaining)}</td>
			<td class="text-right ${canBuy ? "text-success" : "text-danger"}" data-number="${costs[0]?.[1] || 0}" title="${FH.t('Boxes.ShopAssist.Max')}: ${maxBuys === Infinity ? "∞" : maxBuys}x">
				${costs.map(([res, cost]) => `<div>${slot.discount > 0 ? `<s>${FH.HTML.Format(slot.baseCost.resources[res])}</s> ` : ""}${FH.HTML.Format(cost)}${srcLinks.icons(res)}</div>`).join("")}
			</td>
		</tr>`;
	},

	getStock: (reward) => {
		let stock = null,
			AssembledStock = null;
		if (reward.type == "building") {
			buildingId = reward.id.replace("building#","")
			stock = Object.values(FH.Main.Inventory).find(x=>x.item.cityEntityId === buildingId)?.inStock || 0;
		}
		if (reward.subType == "fragment") 
			AssembledStock = shopAssist.getStock(reward.assembledReward).stock;
		
		if (reward.subType == "selection_kit")
			stock = Object.values(FH.Main.Inventory).find(x=>x.item.selectionKitId === reward.id)?.inStock || 0;
		if (reward.subType == "upgrade_kit")
			stock = Object.values(FH.Main.Inventory).find(x=>x.item.upgradeItemId === reward.id)?.inStock || 0;
		if (reward.type == "unit") 
			stock = Object.values(Unit?.Cache?.counts||{}).find(x=>x.unitTypeId === reward.unit.unitTypeId)?.unattached || "???";
		if (reward.type == "ally")
			stock = Object.values(FH.Main.Allies.allyList || {}).filter(ally => ally.allyId === reward.subType).length;
		if (reward.type == "resource") 	{
			let id = /#(.*?)#/.exec(reward.id)?.[1];
			stock = FH.RessourceStock[id]
		}
		if (stock === null)
			stock = Object.values(FH.Main.Inventory).find(x=>x.item.id === reward.id || x.item.reward?.id && x.item.reward?.id===/(^.*?#(\(.*?\)|[^#])*)/.exec(reward.id)?.[1])?.inStock || 0;
		return {
			stock: AssembledStock !== null ? AssembledStock : stock,
			fragments: AssembledStock !== null ? stock : null
		}
			
	},

	getBuildingIds: (reward) => {
		let Ids = [];
		if (!reward) return Ids;
		let getFromUpgrade = (id)=>{
			let steps = (FH.Main.BuildingUpgrades || Kits.upgradeItems)?.[id]?.upgradeSteps || [];
			return steps[steps.length-1]?.buildingIds || [];
		}
		if (reward.type == "building") {
			Ids.push(reward.subType);
		} else if (reward.subType == "fragment") {
			Ids.push(...shopAssist.getBuildingIds(reward.assembledReward));
		} else if (reward.subType == "selection_kit") {
			for (let option of FH.Main.SelectionKits?.[reward.id]?.options || []) {
				if (option.item.__class__ == "BuildingItemPayload") Ids.push(option.item.cityEntityId)
				if (option.item.__class__ == "UpgradeKitPayload") Ids.push(...getFromUpgrade(option.item.upgradeItemId))
			}
		} else if (reward.subType == "upgrade_kit") {
			Ids.push(...getFromUpgrade(reward.id));
		} else if (reward.type == "chest") {
			for (let rew of reward.possible_rewards || []) {
				Ids.push(...shopAssist.getBuildingIds(rew.reward));
			}
		}
		Ids = Array.from(new Set(Ids));
		return Ids
	},

	// all buildings obtainable in the current shop (directly or via kits), excluding sold out offers
	getAllBuildingIds: () => {
		let Ids = [];
		for (let slot of shopAssist.slots || []) {
			if (slot.purchaseLimit?.maxPurchases && !slot.purchaseLimit.remainingPurchases) continue;
			Ids.push(...shopAssist.getBuildingIds(slot.reward));
		}
		return Array.from(new Set(Ids));
	},

	TT: async (e) => {
		let buildingIds=e?.currentTarget?.dataset?.ids.split(",")
		if (!buildingIds) return

		let eff = Object.assign({},...Productions.rateBuildings(buildingIds,true,FH.CurrentEra)?.map(x=>({[x.entityId]:Math.round(100 * x.rating?.totalScore||0)})))
		return FH.Tooltips.BuildingsSideBySide(buildingIds.map(id => ({id: id, era: FH.CurrentEra, eff: eff[id]})))
	},
	
	// Every rarity of an ally adds a skill to the ones below it
	allyTT: (e) => {
		let slot = shopAssist.slots.find(slot => slot.slotId === e?.currentTarget?.dataset?.slotid);
		if (!slot) return;

		let {Allies} = FH.Main;
		let ally = slot.reward.subType === "fragment" ? slot.reward.assembledReward : slot.reward;
		let allyId = ally.subType;
		let offeredRarity = ally.rarity?.value;
		let level = ally.level || 1;
		let maxLevel = Allies.rarities?.[offeredRarity]?.maxLevel || 100;
		let offeredIndex = Allies.rarityOrder.indexOf(offeredRarity);

		let rows = Allies.rarityOrder.map((rarity, index) => {
			// The name starts with the value and its unit ("5%", "6x"), the number alone has no unit
			let getValues = (atLevel) => AllySkills.GetSkills(allyId, rarity, atLevel, FH.CurrentEra)
				.map(skill => `<div>${skill.icon} ${skill.name.match(/^[\d.,]+\S*/)?.[0] || skill.number}</div>`).join("");
			return `<tr class="${index <= offeredIndex ? "bg-green" : ""}">
				<td>${Allies.rarityStars(rarity)}</td>
				<td>${getValues(level)}</td>
				<td>${getValues(maxLevel)}</td>
			</tr>`;
		});
		let copies = Object.values(Allies.allyList || {}).filter(copy => copy.allyId === allyId);
		let owned = copies.map(copy => `<div>${Allies.rarityStars(copy.rarity.value)} ${FH.t('Boxes.AllyList.Level')} ${copy.level}</div>`).join("");

		return `<div class="ally-skill-tt shopAllyTT">
			<h2><img class="shopAllyPortrait" src="${shopAssist.getImage(ally)}" alt=""> ${FH.HTML.escapeHtml(ally.name)}</h2>
			<table class="foe-table">
				<tr>
					<th>${FH.t('Boxes.AllySkills.Rarity')}</th>
					<th>${FH.t('Boxes.AllyList.Level')} ${level}</th>
					<th>${FH.t('Boxes.AllyList.Level')} ${maxLevel}</th>
				</tr>
				${rows.join("")}
				<tr><td>${FH.t('Boxes.Kits.InStock')}</td><td colspan="2">${owned || FH.t('Boxes.AllySkills.NotOwned')}</td></tr>
			</table>
		</div>`;
	},

	checkAlerts: () => {
		for (let [key,slot] of Object.entries(shopAssist.alerts)) {
			if (shopAssist.alertsTriggered[key]) continue;
			if (slot.purchaseLimit?.maxPurchases && !slot.purchaseLimit.remainingPurchases) continue;
			let canBuy = true;
			for (let [res, amount] of Object.entries(slot.baseCost?.resources||{})) {
				let cost = Math.ceil(amount*(1-(slot.discount||0)))
				if (FH.RessourceStock[res] >= cost) continue;
				canBuy = false;
				break;
			}
			if (canBuy) {
				shopAssist.alertsTriggered[key] = true;
				let shopId = key.split("#")[0];
				FH.HTML.ShowToastMsg({
					show: 'force',
					head: FH.t('Boxes.ShopAssist.Shop') + ' - ' + (shopAssist.shopMeta?.[shopId]?.name||""),
					text: FH.t('Boxes.ShopAssist.canBeBought')+": " + slot.reward.name,
					type: 'success',
					hideAfter: 60000
				});
			}
		}
	},

	// todo
    ShowSettings: () => {
		let autoOpen = Settings.GetSetting('ShowShopAssist');

        let h = [];
        h.push(`<p><label><input id="shopAssistAutoOpen" type="checkbox" ${(autoOpen === true) ? ' checked="checked"' : ''} />${FH.t('Boxes.Settings.Autostart')}</label></p>`);
        h.push(`<p><label>${FH.t('General.Fragments')}: <select id="shopAssistFragments">
			<option value="kits">${FH.t('Boxes.Kits.Kits')} (0.95)</option>
			<option value="fragments" ${shopAssist.showFragments ? 'selected' : ''}>${FH.t('General.Fragments')} (950/1000)</option>
		</select></label></p>`);
        h.push(`<p><button onclick="shopAssist.SaveSettings()" id="save-shop-settings" class="btn saveSettings">${FH.t('Boxes.Settings.Save')}</button></p>`);

        $('#shopAssistSettingsBox').html(h.join(''));
    },

    SaveSettings: () => {
        let value = false;
		if ($("#shopAssistAutoOpen").is(':checked'))
			value = true;
		FH.Storage.setItem('ShowShopAssist', value);
		shopAssist.showFragments = $("#shopAssistFragments").val() === "fragments";
		FH.Storage.setItem("shopAssist.showFragments", JSON.stringify(shopAssist.showFragments));
		shopAssist.updateDialog();
		
		$(`#shopAssistSettingsBox`).remove();
    },
};

FH.Tooltips.addCallback('shopAssistSingle', shopAssist.TT);
FH.Tooltips.addCallback('shopAssistAlly', shopAssist.allyTT);

let ShopLog = {
	shopFilter: "all",

	Show: () => {
        if ($('#shopLog').length === 0) {
			FH.HTML.Box({
				id: 'shopLog',
				title: FH.t('Boxes.ShopLog.Title'),
				auto_close: true,
				dragdrop: true,
				minimize: true,
				resize : true,
				settings: ShopLog.ShowSettings,
			});
		}
		
		ShopLog.BuildContent();
    },

	BuildContent: async () => {
		await IndexDB.getDB();
		let log = await IndexDB.db.shopLog.orderBy('date').reverse().toArray();

		let shops = Object.fromEntries(log.map(x => [x.shopId, x.shopName]));
		if (!shops[ShopLog.shopFilter]) ShopLog.shopFilter = "all";

		let o = `<div class="p5 dark-bg">
			<select id="shopLogFilter" class="clickable">
				<option value="all">${FH.t('Boxes.ShopLog.AllShops')}</option>
				${Object.entries(shops).map(([id, name]) => `<option value="${id}" ${id === ShopLog.shopFilter ? "selected" : ""}>${name}</option>`).join("")}
			</select>
		</div>
		<table class="foe-table exportable" style="width:100%">
			<thead><tr>
				<th data-export="${FH.t('General.Date')}">${FH.t('General.Date')}</th>
				<th data-export="${FH.t('Boxes.ShopLog.Shop')}">${FH.t('Boxes.ShopLog.Shop')}</th>
				<th data-export="${FH.t('Boxes.ShopAssist.Item')}">${FH.t('Boxes.ShopAssist.Item')}</th>
				<th class="tdmin" data-export="${FH.t('Boxes.ShopLog.Amount')}">${FH.t('Boxes.ShopLog.Amount')}</th>
				<th data-export="${FH.t('Boxes.ShopAssist.Costs')}">${FH.t('Boxes.ShopAssist.Costs')}</th>
			</tr></thead>
		<tbody>`;
		for (let entry of log) {
			if (ShopLog.shopFilter !== "all" && entry.shopId !== ShopLog.shopFilter) continue;
			o += `<tr>
				<td exportvalue="${moment(entry.date).format('YYYY-MM-DD HH:mm:ss')}">${FH.DateFormat.format(entry.date, 'dateTimeLong')}</td>
				<td>${entry.shopName}</td>
				<td>${entry.reward.name}</td>
				<td class="text-right" exportvalue="${entry.amount}">${FH.HTML.Format(entry.amount)}x</td>
				<td class="text-right" exportvalue="${Object.entries(entry.costs).map(([res, cost]) => cost + " " + res).join(", ")}">${Object.entries(entry.costs).map(([res, cost]) => `<div>${FH.HTML.Format(cost)}${srcLinks.icons(res)}</div>`).join("")}</td>
			</tr>`;
		}
		o += `</tbody></table>`;
		$(`#shopLogBody`).html(o);

		$("#shopLogFilter").on("change", function () {
			ShopLog.shopFilter = this.value;
			ShopLog.BuildContent();
		});
	},

	ShowSettings: () => {
		let h = `<p class="text-left">${FH.t('Boxes.General.Export')}: 
		<button class="btn" onclick="FH.HTML.ExportTable($('#shopLogBody').find('.foe-table.exportable'), 'csv', 'ShopLog')">CSV</button>
		<button class="btn" onclick="FH.HTML.ExportTable($('#shopLogBody').find('.foe-table.exportable'), 'json', 'ShopLog')">JSON</button>
		</p>`;
		$('#shopLogSettingsBox').html(h);
	}
};