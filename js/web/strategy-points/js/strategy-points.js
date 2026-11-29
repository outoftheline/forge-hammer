/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
*/


FH.proxy.addHandler('ResourceShopService', 'getContexts', (data)=> {
	if (data['responseData']['0']['context'] !== 'forgePoints') {
		return;
	}

	let offer = data.responseData[0].offers[0];
	StrategyPoints.RefreshBuyableForgePoints(offer.formula);
});

FH.proxy.addHandler('ResourceShopService', 'buyOffer', (data)=> {
	if (data['responseData']['gains'] === undefined || data['responseData']['gains']['resources'] === undefined || data['responseData']['gains']['resources']['strategy_points'] === undefined) {
		return;
	}
	StrategyPoints.RefreshBuyableForgePoints(data.responseData.formula);
});


// GEX started
FH.proxy.addCustomHandler('ActiveMapUpdated', () => {
	StrategyPoints.ShowFPBar();
});

FH.proxy.addCustomHandler('ResourcesUpdated', () => {
	StrategyPoints.ShowFPBar();
});

FH.proxy.addCustomHandler('InventoryUpdated', () => {
	//Fp packages often trigger more than one Inventory Update - only update the bar once
	if (StrategyPoints.delay) clearTimeout(StrategyPoints.delay);
	StrategyPoints.delay = setTimeout(()=>{
		StrategyPoints.RefreshBar();
		StrategyPoints.delay = null;
	},100);
});


let StrategyPoints = {
	InventoryFP: 0,
	delay: null,
	pickupProductionId: null,
	pickupProductionBuilding: null,

	db: null,

	/**
	 *
	 * @returns {Promise<void>}
	 */
	checkForDB: async (playerID)=> {
		const FP_DBName = `ForgeHammerDB_FPCollector_${playerID}`;

		StrategyPoints.db = new Dexie(FP_DBName);

		StrategyPoints.db.version(1).stores({
			ForgePointsStats: '++id,place,event,notes,amount,date'
		});
		StrategyPoints.db.version(2).stores({
			ForgePointsStats: '++id,counter,event,notes,amount,date'
		});

		LegacyDB.attach(StrategyPoints.db);

		StrategyPoints.db.open();
	},


	insertIntoDB: async (data)=> {

		await StrategyPoints.db.ForgePointsStats.put(data);

		// if fp-collector box is open, update
		if( $('#fp-collectorBodyInner').length > 0 )
		{
			await FPCollector.buildBody();
		}
	},


	ShowFPBar: ()=>{
		// necessary to wait for gift in gbg + diplomatic gift
		setTimeout(()=>{
			const availableFPs = (FH.RessourceStock['strategy_points'] !== undefined ? FH.RessourceStock['strategy_points'] : 0);

			FH.HammerBar.setItem({
				id: 'hammerbar-fp-bar',
				maps: ['gex', 'era_outpost', 'OtherPlayer'],
				content: `<div class="number">${availableFPs}</div><div class="bars">${'<span></span>'.repeat(Math.min(availableFPs, 10))}</div>`,
				title: FH.t('StrategyPoints.FPInBar'),
				class: `fpbar${availableFPs >= 10 ? ' full' : ''}`,
				plain: true,
				order: -2
			});
		}, 800);

	},



	/**
	 * Buyable FPs + formula
	 *
	 * @param formula
	 * @constructor
	 */
	RefreshBuyableForgePoints: (formula) => {

		let amount = 0;
		let currentlyCosts = formula.baseValue;
		let boughtCount = formula.boughtCount;
		let factor = formula.factor;

		for(let counter = 1; counter <= boughtCount; counter++) {
			currentlyCosts += factor;
		}

		for(let money = FH.RessourceStock.money; money >= currentlyCosts; money--) {
			currentlyCosts += factor;
			money -= currentlyCosts;
			amount++;
		}

		FH.HammerBar.setItem({
			id: 'hammerbar-fp-buyable',
			maps: ['main', 'era_outpost', 'OtherPlayer'],
			content: FH.HTML.Format(amount),
			title: FH.t('StrategyPoints.BuyableFP'),
			class: 'buyable-fp',
			order: -1
		});
	},


	/**
	 * Tiny FP bar on top of the screen
	 *
	 * @param value
	 * @constructor
	 */
	RefreshBar: () => {
		StrategyPoints.InventoryFP = Object.values(FH.Main.Inventory).filter(x=>x.item.__class__ == "ForgePointPackagePayload").reduce((total,x) => total + (x.inStock || 0) * (x.item?.resource_package?.gain || 0),0)

		FH.HammerBar.setItem({
			id: 'hammerbar-fp-storage',
			maps: ['main', 'gex', 'era_outpost', 'OtherPlayer'],
			content: FH.HTML.Format(StrategyPoints.InventoryFP),
			class: 'fp-storage',
			order: -3
		});

		StrategyPoints.ShowFPBar();
	},


	/**
	 * Returns the stock and the bar FPs
	 *
	 * @returns {*|number}
	 * @constructor
	 */
	get AvailableFP() {
		let Ret = (FH.RessourceStock['strategy_points'] !== undefined ? FH.RessourceStock['strategy_points'] : 0);
		Ret += StrategyPoints.InventoryFP;
		return Ret;
	},
};
