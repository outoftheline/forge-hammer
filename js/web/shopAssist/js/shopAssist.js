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
	shopAssist.showDiscount = data.responseData.refresh?.refreshAt - FH.GameTime.get() < 24*3600; //only show discount if less than 24h to next refresh
	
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
	if ($('#shopAssist').length > 0) shopAssist.Show();

	await IndexDB.getDB();
	await IndexDB.db.shopLog.add(entry);
	if ($('#shopLog').length > 0) ShopLog.BuildContent();
});

FH.proxy.addHandler('ItemStoreService', 'refreshStore', (data, postData) => {
	shopAssist.slots = data.responseData.slots;
	shopAssist.storeId = data.responseData.id;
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
});

let shopAssist = {
	slots: null,
	storeId:null,
	alertsTriggered: {},
	shopMeta:JSON.parse(FH.Storage.getItem("shopAssist.shopMeta")||"{}"),
	favourites: JSON.parse(FH.Storage.getItem("shopAssist.favourites")||"{}"),
	favouritesOnly: JSON.parse(FH.Storage.getItem("shopAssist.favouritesOnly")||"false"),
	currencyfilter:{},
	alerts: JSON.parse(FH.Storage.getItem("shopAssist.alerts")||"{}"),
	timeout: null,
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
        
			FH.HTML.Box({
				id: 'shopAssist',
				title: FH.t('Boxes.ShopAssist.Title'),
				auto_close: true,
				dragdrop: true,
				minimize: true,
				resize : true,
				settings: shopAssist.ShowSettings,
			});
		}
		
		shopAssist.updateDialog();
    },
	
	updateDialog: () => {
		shopAssist.allTTContent = {};
        if ($('#shopAssist').length === 0) return;

		let resources = "";
		let newFilter = {};
		
		for (let res of shopAssist.shopMeta[shopAssist.storeId].resources) {
			newFilter[res] = shopAssist.currencyfilter[res] ?? true;
			resources += `<span class="shopResource ${newFilter[res]?"active":""} clickable" data-original-title="${FH.t('Boxes.ShopAssist.filterCurrency')}" data-currency="${res}">${FH.HTML.Format(FH.RessourceStock[res]||0)}${srcLinks.icons(res)}</span>`
		}
		shopAssist.currencyfilter = newFilter;

		let h = `<div class="flex between p5 dark-bg">
			<div>
				<input type="checkbox" id="shopAssistFav" class="clickable"><label for="shopAssistFav" class="clickable">&nbsp;${FH.t("Boxes.ShopAssist.onlyFavourites")}</label>
				<input type="checkbox" id="shopAssistUnlock" class="clickable"><label for="shopAssistUnlock" class="clickable">&nbsp;${FH.t("Boxes.ShopAssist.onlyUnlocked")}</label>
				<input type="text" id="shopAssistSearch" placeholder="${FH.t('General.Search')}">
				<button id="shopAssistRateBuildings" class="btn btn-slim" data-original-title="${FH.t('Boxes.ShopAssist.RateBuildingsDesc')}">${FH.t('Boxes.ShopAssist.RateBuildings')}</button>
				<button id="openShopLog" class="btn btn-slim">${FH.t('Boxes.ShopLog.Title')}</button>
			</div>
			<div>
				${resources}
			</div>
		</div>
		<table class="shopAssistTable foe-table" style="width:100%">
			<thead>
				<tr>
					<th>★</th>
					<th></th>
					<th>${FH.t("Boxes.ShopAssist.Item")}</th>
					<th>🔒</th>
					<th>${FH.t("Boxes.ShopAssist.Inventory")}</th>
					<th>${FH.t("Boxes.ShopAssist.Single")}</th>
					<th>${FH.t("Boxes.ShopAssist.Missing")}</th>
					<th>${FH.t("Boxes.ShopAssist.Max")}</th>
				</tr>
			</thead>`
		let hasFavourites =  Object.keys(shopAssist.favourites?.[shopAssist.storeId]||{}).length>0;
		let addRow = (slot) =>{
			let h = ``;
			let stock = shopAssist.getStock(slot.reward);
			let neededFragments = null;
			let neededBuys = null;
			
			let limitedBuys = slot.purchaseLimit ? slot.purchaseLimit.remainingPurchases || 0 : Infinity;
			if (slot.reward.subType == "fragment") {
				neededFragments = Math.max(slot.reward.requiredAmount-((stock.fragments||0)%slot.reward.requiredAmount),0);
				neededBuys = Math.ceil(neededFragments/slot.reward.amount);
				neededFragments = neededBuys * slot.reward.amount;
			}
			let buildingList = shopAssist.getBuildingIds(slot.reward)
			let limitReached = slot.purchaseLimit?.maxPurchases && !slot.purchaseLimit.remainingPurchases;
			let hasLock = ('unlockConditions' in slot) && (slot.unlockConditions.length > 0);
			let unlocked = true;
			for (let u of slot.unlockConditions||[]) {
				if (u.type == "resource_spend") 
					for (let [r,amount] of Object.entries(u?.resourcesVO?.resources||{})) {
						if ((shopAssist.unlockProgress?.[u.type+"#"+r]||0) < amount) {
							unlocked = false;
							break;
						}
					}
				else if (u.type == "grand_prize_progress") {
					if ((shopAssist.unlockProgress?.[u.type+"#"+u.context]||0) < u.amount) {
							unlocked = false;
							break;
						}
				}
				else if (u.type == "rarity") {
					if ((shopAssist.unlockProgress?.[u.type+"#"+u.rarityPurchase.rarity.value]||0) < u.rarityPurchase.amount) {
							unlocked = false;
							break;
						}
				}
			}
			let isdiscounted = slot.discount && slot.discount>0 && shopAssist.showDiscount;
			currencyClasses = " ";
			Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
				currencyClasses += "currency-" + res + " ";
			})

			//Favourites + Alerts
			h += `<tr class="${currencyClasses + (shopAssist.favourites?.[shopAssist.storeId]?.[slot.slotId] ? "isShopFavourite " : "") + (unlocked ? "isUnlocked " : "") + (hasLock ? "hasLock " : "") +((slot.purchaseLimit?.maxPurchases && !slot.purchaseLimit.remainingPurchases) ? "soldOut" : "")}">
			<td>
				<div class="shopFavourite clickable" data-id="${slot.slotId}"></div>
				<div class="shopAlert clickable ${(shopAssist.alerts[shopAssist.storeId + "#" + slot.slotId]) ? "alertActive" : ""}" data-id="${shopAssist.storeId + "#" + slot.slotId}"></div>
			</td>`
			//Rarity
			h += `<td>
				<img src="${(slot.rarity?.value || "none") != "none" ? srcLinks.get("/item_store/store_shared/item_store_rarity_icon_"+slot.rarity.value+".png",true,true):""}" alt="">
			</td>`
			//name
			h+=`<td data-ids="${buildingList}" class="helperTT" data-callback_tt="${buildingList.length>0?'shopAssistSingle':'shopAssistAll'}" data-slotid="${slot.slotId}A">${(slot.reward.target?srcLinks.icons("booster_target_"+slot.reward.target):"")+slot.reward.name}</td>`			
			if (slot.reward?.assembledReward?.type == "ally") {
				let allTT = `<table class="foe-table shopAssistTable">
							<tr><th><img src=${srcLinks.get("/historical_allies/portraits/historical_allies_portrait_ally_"+slot.reward.assembledReward.iconAssetName+".png",true)} style="height:unset">
							${FH.Main.Allies.rarityStars(slot.reward.assembledReward.rarity.value)}</th></tr>
							<tr><td> ${FH.Main.Allies.boosts(slot.reward.assembledReward.boosts)}</td></tr>
							</table>`
				shopAssist.allTTContent[slot.slotId+"A"] = allTT;
			}

			
			// Lock conditions
			let costs = "";
			if (hasLock && !unlocked) {
				costs += "🔒";
				for (let u of slot.unlockConditions||[]) {
					if (u.type == "resource_spend") 
						for (let [r,amount] of Object.entries(u?.resourcesVO?.resources||{})) {
							costs += `<div class="text-right">` + FH.HTML.Format((shopAssist.unlockProgress?.[u.type + "#"+r])||0) + "/" + amount + srcLinks.icons(r) + "</div>"
						}
					else if (u.type == "grand_prize_progress") {
							costs += `<div class="text-right">` + FH.HTML.Format((shopAssist.unlockProgress?.[u.type + "#" + u.context])||0) + "/" + u.amount + srcLinks.regEx(RegExp(`store.*?${u.context.replace("_event","")}.*?grand_prize`)) + "</div>"
					}
					else if (u.type == "rarity") {
							costs += `<div class="text-right">` + FH.HTML.Format((shopAssist.unlockProgress?.[u.type + "#" + u.rarityPurchase.rarity.value])||0) + "/" + u.rarityPurchase.amount + '<img src="' + srcLinks.get("/item_store/store_shared/item_store_rarity_icon_common.png",true) + '"></div>'
					}
				}
			}
			h += `<td class="${unlocked ? "" : "locked"}"}">
				${costs}
			</td>`
			//Inventory
			h += `<td>
				<div>${stock.stock ? FH.HTML.Format(stock.stock) : ""}</div>
				<div>${slot.reward.subType == "fragment" ? srcLinks.icons("icon_tooltip_fragment") + FH.HTML.Format(stock.fragments||0)+"/"+FH.HTML.Format(slot.reward.requiredAmount) : ""}</div>
			</td>`
			//Costs single
			costs = "";
			let canBuy = true;
			Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
				let cost = Math.ceil(amount*(1-(slot.discount||0)));
				if (FH.RessourceStock[res] == undefined || FH.RessourceStock[res]<cost) 
					canBuy = false;
				costs += `<div class="text-right${isdiscounted ? " shopDiscount":""}">` + FH.HTML.Format(cost) + srcLinks.icons(res) + "</div>"
			})
			h += `<td class="costs ${(canBuy && !limitReached && unlocked) ? "canBuy" : "canNotBuy"}">
				${costs}
			</td>`
			if (slot.reward.subType == "fragment") {
				//costs complete
				costs = "";
				canBuy = true;
				Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
					let cost = neededBuys * Math.ceil(amount*(1-(slot.discount||0)));
					if ((FH.RessourceStock[res] || 0) < cost) 
						canBuy = false;
					costs += `<div class="text-right">${FH.HTML.Format(cost) + srcLinks.icons(res)}</div>`
				})
				h += `<td class="costs ${(canBuy && !limitReached && unlocked) ? "canBuy" : "canNotBuy"} helperTT" data-callback_tt="shopAssistAll" data-slotid="${slot.slotId}F">
					<div><span>${srcLinks.icons("icon_tooltip_fragment") + FH.HTML.Format(neededFragments)}</span> <span>(${neededBuys}x)</span></div>
					${costs}
				</td>`
				//costs full
				if (neededFragments < slot.reward.requiredAmount) { 
					let allTT = '<table class="foe-table shopAssistTable"><tr><th>' + FH.t("Boxes.ShopAssist.Full") + `</th></tr><tr>`;
					costs = "";
					canBuy = true;
					fullBuys = Math.floor(slot.reward.requiredAmount / slot.reward.amount);
					Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
						let cost = fullBuys * Math.ceil(amount*(1-(slot.discount||0)));
						if ((FH.RessourceStock[res] || 0) < cost) canBuy = false;
						costs += `<div class="text-right">` + FH.HTML.Format(cost) + srcLinks.icons(res)+ "</div>"
					})
					allTT += `<td class="costs ${(canBuy && !limitReached && unlocked) ? "canBuy" : "canNotBuy"}">
							<div>${slot.reward.subType == "fragment" && fullBuys < Infinity && fullBuys > 0 ? `<span>${srcLinks.icons("icon_tooltip_fragment") + FH.HTML.Format(fullBuys * slot.reward.amount)}</span>`:``} <span>(${fullBuys}x)</span></div> 
							${costs}
							</td></tr></table>`
					shopAssist.allTTContent[slot.slotId+"F"] = allTT;
				}
			} else {
				h += `<td></td>`
			}
			//costs max
			costs = "";
			canBuy = false;
			let maxBuys = Math.min(slot.flag?.value=="increasingCosts" ? 1 : Infinity,limitedBuys);
			if (maxBuys > 0) {
				Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
					maxBuys = Math.min(maxBuys,Math.floor((FH.RessourceStock[res] || 0) / Math.ceil(amount*(1-(slot.discount||0)))));
				})
			}
			if (maxBuys != Infinity && maxBuys > 0) {
				canBuy = true;
				Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
					let cost = maxBuys * Math.ceil(amount*(1-(slot.discount||0)));
					costs += `<div class="text-right">` + FH.HTML.Format(cost) + srcLinks.icons(res)+ "</div>"
				})
			}
			h += `<td class="costs ${(maxBuys>0 && maxBuys==limitedBuys) || (maxBuys>0 && limitedBuys == Infinity)?"canBuy":""} ${limitedBuys > 0 && limitedBuys < Infinity ? 'helperTT" data-callback_tt="shopAssistAll" data-slotid="' + slot.slotId + '"':'"'}>
					<div>
						${slot.reward.subType == "fragment" && maxBuys != Infinity && maxBuys != 0 ? 
							`<span>${srcLinks.icons("icon_tooltip_fragment") + FH.HTML.Format(maxBuys*slot.reward.amount)}</span>`:``} 
						<span>(<span class="${maxBuys>0 ? "buyable":""}">${maxBuys}</span>${slot.flag?.value!="increasingCosts" && limitedBuys > 0 && limitedBuys < Infinity ? "/" + limitedBuys : (slot.flag?.value=="increasingCosts" && limitedBuys > 0 ? "/?" :"x")})
						</span>
					</div> 
					${costs}
				</td>`
			h += `</tr>`
			//costs all
			if (limitedBuys > 0 && limitedBuys < Infinity && limitedBuys > maxBuys) {
				let allTT = '<table class="foe-table shopAssistTable"><tr><th>' + FH.t("Boxes.ShopAssist.All") + `</th></tr><tr>`;
				costs = "";
				canBuy = true;
				Object.entries(slot.baseCost?.resources||{}).forEach(([res, amount])=>{
					let cost = limitedBuys * Math.ceil(amount*(1-(slot.discount||0)));
					if ((FH.RessourceStock[res] || 0) < cost) canBuy = false;
					costs += `<div class="text-right">` + FH.HTML.Format(cost) + srcLinks.icons(res)+ "</div>"
				})
				allTT += `<td class="costs ${(canBuy && !limitReached && unlocked) ? "canBuy" : "canNotBuy"}">
						<div>${slot.reward.subType == "fragment" && limitedBuys < Infinity && limitedBuys > 0 ? `<span>${srcLinks.icons("icon_tooltip_fragment") + FH.HTML.Format(limitedBuys * slot.reward.amount)}</span>`:``} <span>(${limitedBuys}x)</span></div> 
						${costs}
						</td></tr></table>`
				shopAssist.allTTContent[slot.slotId] = allTT;
			}
			return h;
		}

		let later = []
		
		for (let slot of shopAssist.slots) {
			if (shopAssist.alerts[shopAssist.storeId + "#" + slot.slotId]) shopAssist.alerts[shopAssist.storeId + "#" + slot.slotId] = structuredClone(slot); //update alert data
			if (slot.purchaseLimit?.maxPurchases && !slot.purchaseLimit.remainingPurchases) {
				later.push(slot);
				continue;
			}
			h += addRow(slot);			
		}
		for (let slot of later)
			h += addRow(slot);

		
		h += `</table>`
        
        
        $('#shopAssistBody').html(h);
		$('#shopAssistFav').prop("checked",shopAssist.favouritesOnly && hasFavourites);
		if (shopAssist.favouritesOnly && hasFavourites) {
			$(".shopAssistTable").addClass("favouritesOnly");
		};
		$("#shopAssistFav").on("change",function(e){
			shopAssist.favouritesOnly = e.currentTarget.checked;
			FH.Storage.setItem("shopAssist.favouritesOnly",JSON.stringify(shopAssist.favouritesOnly));
			if (shopAssist.favouritesOnly) {
				$(".shopAssistTable").addClass("favouritesOnly");
			} else {
				$(".shopAssistTable").removeClass("favouritesOnly");
			}
		});
		$('#shopAssistUnlock').prop("checked",shopAssist.unlockedOnly);
		if (shopAssist.unlockedOnly) {
			$(".shopAssistTable").addClass("unlockedOnly");
		};
		$("#shopAssistUnlock").on("change",function(e){
			shopAssist.unlockedOnly = e.currentTarget.checked;
			FH.Storage.setItem("shopAssist.unlockedOnly",JSON.stringify(shopAssist.unlockedOnly));
			if (shopAssist.unlockedOnly) {
				$(".shopAssistTable").addClass("unlockedOnly");
			} else {
				$(".shopAssistTable").removeClass("unlockedOnly");
			}
		});
		$("#shopAssistSearch").off().on("change",function(e){
			let searchWord = e.currentTarget.value?.toLowerCase();
			$(".shopAssistTable").addClass("searchFilter");
			$(".shopAssistTable tr").removeClass("searchResult");
			if (searchWord === "") { $(".shopAssistTable").removeClass("searchFilter"); return; }

			$('.shopAssistTable tr').each(function () {
                let tr = $(this);
   
				let found = tr.text().toLowerCase().indexOf(searchWord)
				if (found !== -1) {
					tr.addClass('searchResult');
				}
            });
		});
		$("#shopAssistRateBuildings").off().on("click",function(){
			Productions.addAdditionalBuildings(shopAssist.getAllBuildingIds());
		});
		$("#openShopLog").off().on("click",function(){
			ShopLog.Show();
		});
		$(".shopFavourite").on("click",function(e){
			let id = e.currentTarget.dataset.id;
			if (!shopAssist.favourites?.[shopAssist.storeId]) shopAssist.favourites[shopAssist.storeId] = {}
			shopAssist.favourites[shopAssist.storeId][id] = !shopAssist.favourites[shopAssist.storeId][id];
			if (!shopAssist.favourites[shopAssist.storeId][id]) delete shopAssist.favourites[shopAssist.storeId][id];
			FH.Storage.setItem("shopAssist.favourites",JSON.stringify(shopAssist.favourites));
			e.currentTarget.parentNode.parentNode.classList.toggle("isShopFavourite");
		});
		$(".shopAlert").on("click",function(e){
			let id = e.currentTarget.dataset.id;
			if (!shopAssist.alerts?.[id]) {
				slotId = id.split("#")[1];
				shopAssist.alerts[id] = structuredClone(shopAssist.slots.find(x=>x.slotId === slotId));
			} else {
				delete shopAssist.alerts[id];
			}
			FH.Storage.setItem("shopAssist.alerts",JSON.stringify(shopAssist.alerts));
			e.currentTarget.classList.toggle("alertActive");
		});
		checkCurrencyFilters = () => {
			for (let res of $(".shopResource")) {
				$(".currency-" + res.dataset.currency).addClass("currencyFiltered");
			}
			for (let res of $(".shopResource.active")) {
				$(".currency-" + res.dataset.currency).removeClass("currencyFiltered");
			}
		}
		$(".shopResource").on("click",function(e){
			let res = e.currentTarget.dataset.currency;
			shopAssist.currencyfilter[res] = !shopAssist.currencyfilter[res];
			e.currentTarget.classList.toggle("active");
			checkCurrencyFilters();
		});
		checkCurrencyFilters();
		$('[data-original-title]').tooltip({container: 'body'});
		FH.Storage.setItem("shopAssist.alerts",JSON.stringify(shopAssist.alerts));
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
	
	allTT: async (e) => {
		let slotId=e?.currentTarget?.dataset?.slotid
		if (!slotId) return
	},

	checkAlerts: () => {
		for (let [key,slot] of Object.entries(shopAssist.alerts)) {
			if (shopAssist.alertsTriggered[key]) continue;
			if (slot.purchaseLimit?.maxPurchases && !slot.purchaseLimit.remainingPurchases) continue;
			let canBuy = true;
			for (let [res, amount] of Object.entries(slot.baseCost?.resources||{})) {
				let cost = Math.ceil(amount*(1-(slot.discount||0)))
				if (FH.RessourceStock[res] > cost) continue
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
        h.push(`<p><button onclick="shopAssist.SaveSettings()" id="save-shop-settings" class="btn saveSettings">${FH.t('Boxes.Settings.Save')}</button></p>`);

        $('#shopAssistSettingsBox').html(h.join(''));
    },

    SaveSettings: () => {
        let value = false;
		if ($("#shopAssistAutoOpen").is(':checked'))
			value = true;
		FH.Storage.setItem('ShowShopAssist', value);
		
		$(`#shopAssistSettingsBox`).remove();
    },
};

FH.Tooltips.addCallback('shopAssistSingle', shopAssist.TT);
FH.Tooltips.addCallback('shopAssistAll', shopAssist.allTT);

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
				<td exportvalue="${moment(entry.date).format('YYYY-MM-DD HH:mm:ss')}">${FH.DateFormat.format(entry.date, 'dateTimeShort')}</td>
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