/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
 */

// GBG leader board log
FH.proxy.addHandler('GuildBattlegroundService', 'getPlayerLeaderboard', async (data, postData) => {
	Stats.HandlePlayerLeaderboard(data.responseData);
});

// Gildengefechte
FH.proxy.addHandler('GuildBattlegroundStateService', 'getState', async (data, postData) => {
	if (data.responseData['stateId'] !== 'participating') {
		Stats.HandlePlayerLeaderboard(data.responseData['playerLeaderboardEntries']);
	}
});

// Reward log
FH.proxy.addHandler('RewardService', 'collectReward', async (data, postData) => {
	const r = data.responseData;
	if (!Array.isArray(r)) {
		return;
	}
	var [rewards, rewardIncidentSource] = r; // pair, 1st is reward list, second source of incident, e.g spoils_of_war
    await IndexDB.getDB();
	
	if (rewardIncidentSource == "event_pass") {
		if (postData[0].requestData[0].indexOf('guild_raids') >=0) rewardIncidentSource = 'guild_raids'
	}
	for (let reward of rewards) {

		if (rewardIncidentSource === 'hidden_reward') {
			//split flying island incidents from Ad-chests
			if (FH.ActiveMap == 'cultural_outpost'){
				rewardIncidentSource = 'shards';
			}
		}
		if (rewardIncidentSource === 'living_city') {
			rewardIncidentSource = 'hidden_reward'
		}
		
		if (rewardIncidentSource === 'default') {
			//ignore league rewards and fragment assembly
			if(postData[0].requestMethod === 'useItem'){
				continue;
			}
			//ignore quest rewards
			if(postData[0].requestMethod === 'advanceQuest'){
				continue;
			}
		}
		// Add reward info to the db
		if (!(await IndexDB.db.statsRewardTypes.get(reward.id))) {
			// Reduce amount of saved data
			if (reward.unit) {
				delete reward.unit;
			}
			delete reward.__class__;
			await IndexDB.db.statsRewardTypes.put(reward);
		}
		// Add reward incident record

		await Stats.addReward(rewardIncidentSource, reward.amount ||0, reward.id);
	}
});

FH.proxy.addHandler('RewardService', 'collectRewardSet', async (data, postData) => {
	let rewardIncidentSource = data.responseData.context;
	if (rewardIncidentSource!='guild_raids' && rewardIncidentSource.indexOf('guild_raids')>=0) rewardIncidentSource='guild_raidsP'; //QI-Pass detection
	if (rewardIncidentSource.indexOf('event')<0 && !["guild_raids","guild_raidsP","autoAid"].includes(rewardIncidentSource)) return; //exclude Main city collection "collect all"
	let rewards = data.responseData.reward.rewards;
    await IndexDB.getDB();
	
	for (let reward of rewards) {
		// skip coins from auto aid
		if (rewardIncidentSource == 'autoAid' && (reward.subType == 'money' || reward.id?.startsWith('resource#money'))) continue;

		//QI reward splitting
		let n = 1
		if (rewardIncidentSource == 'guild_raids') {
			let ref = null
			for (ref of (Stats.QI.RewardLookUp?.[Stats.QI.currentNode]?.[reward.type+"#"+reward.subType] || [])) {
				n = reward.amount / ref.amount;
				if (n!=Math.floor(n)) {
					n = 1;
				} else {
					break;
				}
			}			
			if (n!=1) reward = ref;
		}

		// Add reward info to the db
		if (!(await IndexDB.db.statsRewardTypes.get(reward.id))) {
			// Reduce amount of saved data
			if (reward.unit) {
				delete reward.unit;
			}
			delete reward.__class__;
			await IndexDB.db.statsRewardTypes.put(reward);
		}

		// Add reward incident record
		for (let i=0;i<n;i++) {
			let ris = rewardIncidentSource == 'guild_raidsP' ? 'guild_raids' : rewardIncidentSource;
			await Stats.addReward(ris, reward.amount ||0, reward.id);
		}
	}
});

//reward split for QI
FH.proxy.addHandler('GuildRaidsMapService', 'getNodeExtendedInfo', async (data, postData) => {
	let rewards = data.responseData?.reward?.reward?.possible_rewards
	let nodeId = postData?.[0]?.requestData?.[0];
	
	if (!nodeId) return;
	
	Stats.QI.RewardLookUp[nodeId]={}
	
	if (!rewards) 	return
	
	for (let r of rewards) {
		if (r.reward.type == 'chest') {
			for (let c of r.reward.possible_rewards) {
				if (!Stats.QI.RewardLookUp[nodeId][c.reward.type+"#"+c.reward.subType]) Stats.QI.RewardLookUp[nodeId][c.reward.type+"#"+c.reward.subType]=[];
				Stats.QI.RewardLookUp[nodeId][c.reward.type+"#"+c.reward.subType].push(c.reward);
			}
		} else {
			if (!Stats.QI.RewardLookUp[nodeId][r.reward.type+"#"+r.reward.subType]) Stats.QI.RewardLookUp[nodeId][r.reward.type+"#"+r.reward.subType]=[];
			Stats.QI.RewardLookUp[nodeId][r.reward.type+"#"+r.reward.subType].push(r.reward);
		}
	}
}),

FH.proxy.addHandler('GuildRaidsMapService', 'getOverview', async (data, postData) => {
	Stats.QI.currentNode = data.responseData.currentNode;
}),
FH.proxy.addHandler('GuildRaidsMapService', 'move', async (data, postData) => {
	Stats.QI.currentNode = postData[0].requestData[0].pop();
}),


// Player treasure log
FH.proxy.addHandler('ResourceService', 'getPlayerResources', async (data, postData) => {
	const r = data.responseData;
	if (!r.resources) {
		return;
	}

    await IndexDB.getDB();

    await IndexDB.db.statsTreasurePlayerD.put({
		date: moment().startOf('day').toDate(),
		resources: r.resources
	});

	await IndexDB.db.statsTreasurePlayerH.put({
		date: moment().startOf('hour').toDate(),
		resources: r.resources
	});

	StockAlarm.checkResources();
});
FH.proxy.addHandler('ResourceService', 'getPlayerResourceBag', async (data, postData) => {
	if (data.responseData?.type?.value && data.responseData?.type?.value != 'PlayerMain') return; // for now ignore all other source types
	const r = data.responseData?.resources?.resources || data.responseData?.resources;
	if (!r) return;
	
	await IndexDB.getDB();

    await IndexDB.db.statsTreasurePlayerD.put({
		date: moment().startOf('day').toDate(),
		resources: r
	});

	await IndexDB.db.statsTreasurePlayerH.put({
		date: moment().startOf('hour').toDate(),
		resources: r
	});

	StockAlarm.checkResources();
});

// Clan Treasure log
FH.proxy.addHandler('ClanService', 'getTreasury', async (data, postData) => {
	const r = data.responseData;
	if (!r.resources) {
		return;
	}

    await IndexDB.getDB();

	await IndexDB.db.statsTreasureClanD.put({
		date: moment().startOf('day').toDate(),
		clanId: FH.Guild.ID,
		resources: r.resources
	});

	await IndexDB.db.statsTreasureClanH.put({
		date: moment().startOf('hour').toDate(),
		clanId: FH.Guild.ID,
		resources: r.resources
	});
	
	StockAlarm.checkTreasury();
});

FH.proxy.addHandler('ClanService', 'getTreasuryBag', async (data, postData) => {
	if (data.responseData?.type?.value && data.responseData?.type?.value != 'ClanMain') return; // for now ignore all other source types
	const r = data.responseData?.resources?.resources || data.responseData?.resources;
	if (!r) return;
	
    await IndexDB.getDB();

	await IndexDB.db.statsTreasureClanD.put({
		date: moment().startOf('day').toDate(),
		clanId: FH.Guild.ID,
		resources: r
	});

	await IndexDB.db.statsTreasureClanH.put({
		date: moment().startOf('hour').toDate(),
		clanId: FH.Guild.ID,
		resources: r
	});
	
	StockAlarm.checkTreasury();
});

// Guild member ranking points and battles log
FH.proxy.addHandler('ClanService', 'getOwnClanData', async (data, postData) => {
	const r = data.responseData;
	if (!r?.id || !Array.isArray(r.members)) {
		return;
	}

	const members = r.members.reduce((acc, it) => {
		acc[it.player_id] = {
			s: it.score || 0,
			b: it.won_battles || 0
		};
		return acc;
	}, {});

	await IndexDB.getDB();

	await IndexDB.db.statsGuildMembersD.put({
		date: moment().startOf('day').toDate(),
		clanId: r.id,
		members
	});
});

// Player Army log
FH.proxy.addHandler('ArmyUnitManagementService', 'getArmyInfo', async (data, postData) => {
	if (FH.ActiveMap !== 'main') {
		return;
	}

	const r = data.responseData;

	// Convert array to hash to be more compact
	const army = r.counts.reduce((acc, val) => {
		acc[val.unitTypeId] = (val.attached || 0) + (val.unattached || 0);
		return acc;
	}, {});

    await IndexDB.getDB();

	await IndexDB.db.statsUnitsD.put({
		date: moment().startOf('day').toDate(),
		army
	});

    await IndexDB.db.statsUnitsH.put({
		date: moment().startOf('hour').toDate(),
		army
	});

	StockAlarm.checkArmy();
});


let Stats = {

	isVisitingCulturalOutpost: false,
	goodsSubTypes:[],
	ResMap: {
		NoAge: ['money', 'supplies', 'tavern_silver', 'medals', 'premium', 'guild_raids_medals', 'castle_points'],
		special: ['promethium', 'orichalcum', 'mars_ore', 'asteroid_ice', 'venus_carbon', 'unknown_dna','crystallized_hydrocarbons','dark_matter'],
	},

	QI:{
		RewardLookUp:{},
		stage:"",
		currentNode:""
	},
	PlayableEras: [],

	// State for UI
	state: {
		source: 'statsTreasurePlayerD', // Source of data - indexdb table name
		chartType: 'line', // chart type
		eras: {}, // Selected era for filtering data,
		eraSelectOpen: false, // Dropdown
		isGroupByEra: false,
		isRenormalize: false,
		rewardSource: 'battlegrounds_conquest', // filter by type of reward
		currentType: null,
		filter:"",
	},

	/*
	 * Initializes ResMap and PlayableEras
	 */
	Init: () => {
		for (let Era = Technologies.Eras.BronzeAge; Era < Technologies.Eras.NextEra; Era++) {
			let EraName = Technologies.EraNames[Era];
			if (!EraName) continue;

			if (FH.Goods.List.length < 5 * (Era - 1)) break; // Era does not exist yet

			Stats.PlayableEras.push(EraName);
			Stats.ResMap[EraName] = [];

			for (let i = 0; i < 5; i++) {
				if (FH.Goods.List[(Era - 2) * 5 + i]) {
					let g = FH.Goods.List[(Era - 2) * 5 + i].id
					Stats.ResMap[EraName].push(g);
					Stats.goodsSubTypes.push(g);
				}
            }
		}
    },

	DatePickerObj: null,
	DatePickerStart: moment(FH.Main.getCurrentDate()).subtract(6, 'days'),
	DatePickerEnd: moment(FH.Main.getCurrentDateTime()),//.toDate(),

	minDateFilter: null,
	maxDateFilter: moment(FH.Main.getCurrentDate()).toDate(),
	DatePickerFrom: null, //moment(FH.Main.getCurrentDate()).subtract(6, 'days'),//.format('YYYY-MM-DD'),
	DatePickerTo: null, //moment(FH.Main.getCurrentDateTime()),//.format('YYYY-MM-DD'),

	lockDates: [],
	TodayEntries: null,

	playerSources: ['statsTreasurePlayerH', 'statsTreasurePlayerD'],
	treasureSources: ['statsTreasureClanH', 'statsTreasureClanD'],
	unitSources: ['statsUnitsH', 'statsUnitsD'],
	rewardSources: ['statsRewards'],
	rewardSourcesGroupedByType: ['autoAid', 'battlegrounds_conquest'], // reward source tabs where resources are summed up per subtype
	gbgSources: [],
	guildMemberSources: ['guildMemberScore', 'guildMemberBattles'],
	boostSources: {
		boostsProduction: ['forge_points_production', 'goods_production', 'special_goods_production', 'guild_goods_production', 'coin_production', 'supply_production', 'medal_production', 'contribution_boost', 'contribution_boost_gold'],
		boostsQI: ['guild_raids-att_boost_attacker', 'guild_raids-def_boost_attacker', 'guild_raids-att_boost_defender', 'guild_raids-def_boost_defender', 'guild_raids_action_points_collection', 'guild_raids_action_points_capacity', 'guild_raids_coins_production', 'guild_raids_supplies_production', 'guild_raids_coins_start', 'guild_raids_supplies_start', 'guild_raids_goods_start', 'guild_raids_units_start'],
		boostsMilitary: ['att_boost_attacker', 'def_boost_attacker', 'att_boost_defender', 'def_boost_defender', 'critical_hit_chance'],
		boostsGBG: ['battleground-att_boost_attacker', 'battleground-def_boost_attacker', 'battleground-att_boost_defender', 'battleground-def_boost_defender'],
		boostsGE: ['guild_expedition-att_boost_attacker', 'guild_expedition-def_boost_attacker', 'guild_expedition-att_boost_defender', 'guild_expedition-def_boost_defender'],
	},
	isSelectedPlayerSources: () => Stats.playerSources.includes(Stats.state.source),
	isSelectedTreasureSources: () => Stats.treasureSources.includes(Stats.state.source),
	isSelectedUnitSources: () => Stats.unitSources.includes(Stats.state.source),
	isSelectedRewardSources: () => Stats.rewardSources.includes(Stats.state.source),
	isSelectedGBGSources: () => Stats.gbgSources.includes(Stats.state.source),
	isSelectedGuildMemberSources: () => Stats.guildMemberSources.includes(Stats.state.source),
	isSelectedGuildSources: () => Stats.isSelectedTreasureSources() || Stats.isSelectedGuildMemberSources(),
	isSelectedBoostSources: () => Object.hasOwn(Stats.boostSources, Stats.state.source),


	/**
	 * Show Box
	 */
	Show: (event) => {
		if ($('#stats').length === 0) {
			let args = {
				'id': 'stats',
				'title': FH.t('Boxes.Stats.Title'),
				'auto_close': true,
				'dragdrop': true,
				'minimize': true
			};

			FH.HTML.Box(args);
			//moment.locale(18n('Local'));
			FH.HTML.AddCssFile('stats');
			FH.HTML.AddCssFile('unit');

			$('#stats').on('click', '#statsclose', Stats.Destroy);
		}
		else if (!event)
		{
			Stats.Destroy();
			FH.HTML.CloseOpenBox('stats');
			return;
		}

		// If not selected any era, preselect 2 last eras of user
		if (!Object.keys(Stats.state.eras).length) {
			Stats.state.eras = {
				[Technologies.EraNames[FH.CurrentEraID]]: true,
			};
			if (FH.CurrentEraID > 2) {
				Stats.state.eras[Technologies.EraNames[FH.CurrentEraID - 1]] = true;
			}
		}

		Stats.Render();

		// Click action handlers
		$('#statsBody').on('click', '[data-type]', function(){
			const type = $(this).data('type');
			const value = $(this).data('value');

			switch (type) {

				case 'toggleEra':
					Stats.state.eras[value] = !Stats.state.eras[value];
					break;

				case 'eraSelectOpen':
					Stats.state.eraSelectOpen = !Stats.state.eraSelectOpen;
					if (!value) {
						return;
					}
					break;

				case 'selectEras':
					Stats.state.eras = {};
					const values = (value || '').split(',');
					values.forEach(it => Stats.state.eras[it] = true);
					break;

				case 'groupByToggle':
					Stats.state.isGroupByEra = !Stats.state.isGroupByEra;
					break;

				case 'renormalizeToggle':
					Stats.state.isRenormalize = !Stats.state.isRenormalize;
					break;

				case 'selectSource':
					const source = value === 'statsGuild' ? (Stats.isSelectedGuildSources() ? Stats.state.source : 'statsTreasureClanD')
						: value === 'statsBoosts' ? (Stats.isSelectedBoostSources() ? Stats.state.source : 'boostsProduction')
						: value;
					const isChangedToUnit = Stats.unitSources.includes(source) && !Stats.isSelectedUnitSources();
					const isChangedToPlayerSource = ['statsTreasurePlayerH', 'statsTreasurePlayerD'].includes(source) && !Stats.isSelectedPlayerSources();
					const isChangedToClanTreasure = ['statsTreasureClanH', 'statsTreasureClanD'].includes(source) && !Stats.isSelectedTreasureSources();
					const isChangedToReward = Stats.rewardSources.includes(source) && !Stats.isSelectedRewardSources();

					if (isChangedToUnit) {
						// if Changed to units than select all eras by default
						Stats.state.eras = {};
						Object.keys(Stats.ResMap).map(it => Stats.state.eras[it] = true);

					} else if (isChangedToPlayerSource) {
						// If changed to player's treasure select 2 last eras
						Stats.state.eras = {};
						Stats.state.eras = {
							[Technologies.EraNames[FH.CurrentEraID]]: true,
						};
						if (FH.CurrentEraID > 2) {
							Stats.state.eras[Technologies.EraNames[FH.CurrentEraID - 1]] = true;
						}

					} else if (isChangedToClanTreasure) {
						// If changed to treasure select all playable eras
						Stats.state.eras = {};
						Stats.PlayableEras.forEach(era => Stats.state.eras[era] = true);

					} else if (isChangedToReward) {
						Stats.state.rewardSource = 'battlegrounds_conquest';

					}

					Stats.state.source = source || 'statsTreasurePlayerD';
					break;

				case 'setChartType':
					Stats.state.chartType = value;
					break;

				case 'setRewardSource':
					Stats.state.rewardSource = value;
					Stats.RemoveTable();
					break;

				default:
					return;
			}

			Stats.updateOptions();
			Stats.updateCharts();
		});
	},


	Destroy: () => {
		Stats._chartInstance?.destroy();
		Stats._chartInstance = null;
		Stats._lastSeries = null;
		Stats.DatePickerObj?.destroy();
		Stats.DatePickerObj = null;
	},


	RemoveTable: () => {
		$('.stats-data-table').remove();
	},


	/**
	 * Render box content
	 *
	 * @returns {Promise<void>}
	 */
	Render: async () => {
		$('#statsBody').html(`<div class="options">${Stats.RenderOptions()}</div>
							<div class="options-2"></div>
							<div id="statsWrapper">
							<div id="statsTitle"></div>
							<button class="btn btn-slim exportData" onclick="Stats.exportCSV(Stats._lastSeries, 'stats-${moment().format('YYYY-MM-DD')}.csv')" title="CSV">CSV</button><canvas id="statsChart"></canvas>
							<div id="statsLegendWrapper">
								<div class="StatsRewardFilter">
									<input type="text" id="StatsRewardFilter" placeholder="${FH.t("Boxes.Stats.FilterRewards")}" value="${Stats.state.filter}" oninput="Stats.state.filter=this.value;Stats.updateCharts();">
								</div>
								<div id="statsLegend" class="chartLegend"></div>
							</div>
							<div id="statsTooltip" class="chartTooltip" style="display:none;"></div>
							</div>`);

		Stats.updateOptions();
		await FH.helper.loadChartJS();
		await Stats.updateCharts(Stats.DatePickerStart, Stats.DatePickerEnd);
	},


	/**
	 * Update options
	 */
	updateOptions: () => {
		$('#statsBody .options').html(Stats.RenderOptions());

		$('#statsBody').promise().done(function(){
			if ($('#StatsDatePicker').length > 0) {
				$('#StatsDatePicker').text(`${Stats.formatRange()}`);

				// remove from body, because it was attached every time stats were opened
				if (Stats.DatePickerObj) {
					Stats.DatePickerObj.destroy();
					Stats.DatePickerObj = null;
				}

				Stats.DatePickerObj = new Litepicker({
					element: document.getElementById('StatsDatePicker'),
					format: FH.t('Date'),
					lang: FH.Main.Language,
					singleMode: false,
					maxDate: FH.Main.getCurrentDateTime(),
					showWeekNumbers: true,
					endDate: Stats.DatePickerTo,
					startDate: Stats.DatePickerFrom,
					resetButton: true,
					onSelect: async function (start, end) {
						// get now if day is today
						if (end.getDate() === FH.Main.getCurrentDate().getDate() && end.getMonth() === FH.Main.getCurrentDate().getMonth() && end.getYear() === FH.Main.getCurrentDate().getYear()) 
							end = FH.Main.getCurrentDate();
						else
							// otherwise, take end of day for end date
							end.setHours(23);
							end.setMinutes(59);
							end.setSeconds(59);
							end.setMilliseconds(999);

						Stats.DatePickerFrom = start;
						Stats.DatePickerTo = end;
						
						$('#StatsDatePicker').text(`${Stats.formatRange()}`);

						return await Stats.updateCharts({ s: start, e: end });
					},
				});
			}
			else {
				Stats.DatePickerObj = null;
            }
		});
	},


	/**
	 * @param x
	 * @param y
	 * @returns {boolean}
	 */
	equals: (x, y) => JSON.stringify(x) == JSON.stringify(y),


	/**
	 * Render main options
	 *
	 * @returns {string}
	 */
	RenderOptions: () => {
		const selectedEras = Stats.getSelectedEras().sort();

		const btnSelectNoEra = Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnNoEra'),
			isActive: selectedEras.length === 1 && selectedEras[0] === 'NoAge',
			dataType: 'selectEras',
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources() && !Stats.isSelectedUnitSources(),
			value: 'NoAge',
		});

		const btnSelectMyEra = Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnMyEra'),
			isActive: selectedEras.length === 1 && selectedEras[0] === Technologies.EraNames[FH.CurrentEraID],
			dataType: 'selectEras',
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources() && !Stats.isSelectedUnitSources(),
			value: Technologies.EraNames[FH.CurrentEraID]
		});

		const btnSelectNextEra = Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnNextEra'),
			isActive: selectedEras.length === 1 && selectedEras[0] === Technologies.EraNames[FH.CurrentEraID + 1],
			dataType: 'selectEras',
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources() && !Stats.isSelectedUnitSources(),
			value: Technologies.EraNames[FH.CurrentEraID + 1]
		});

		const btnSelectAll = Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnAll'),
			title: FH.t('Boxes.Stats.BtnAllTittle'),
			isActive: Object.keys(Stats.ResMap).length == selectedEras.length,
			dataType: 'selectEras',
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources() && !Stats.isSelectedUnitSources(),
			value: Object.keys(Stats.ResMap).join(','),
		});

		const btnSelectTwoLastEra = Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnLastEras'),
			title: FH.t('Boxes.Stats.BtnLastErasTitle'),
			isActive: (selectedEras.length === 2 &&
				selectedEras.includes(Technologies.EraNames[FH.CurrentEraID]) &&
				selectedEras.includes(Technologies.EraNames[FH.CurrentEraID - 1])),
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources() && !Stats.isSelectedUnitSources(),
			dataType: 'selectEras',
			value: Technologies.EraNames[FH.CurrentEraID] + ',' + Technologies.EraNames[FH.CurrentEraID - 1]
		});

		const btnSelectAllEra = Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnAllPlayableEras'),
			title: FH.t('Boxes.Stats.BtnAllPlayableErasTitle'),
			isActive: Stats.equals(selectedEras, Stats.PlayableEras.slice().sort()),
			dataType: 'selectEras',
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources() && !Stats.isSelectedUnitSources(),
			value: Stats.PlayableEras.join(',')
		});

		const btnGroupByEra = Stats.RenderBox({
			name: FH.t('Boxes.Stats.BtnToggleGroupBy'),
			title: FH.t('Boxes.Stats.BtnToggleGroupByTitle'),
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources(),
			isActive: Stats.state.isGroupByEra,
			dataType: 'groupByToggle',
		});

		const btnGroupRenormalize = Stats.RenderBox({
			name: FH.t('Boxes.Stats.BtnToggleRenormalize'),
			title: FH.t('Boxes.Stats.BtnToggleRenormalizeTitle'),
			disabled: !Stats.isSelectedPlayerSources() && !Stats.isSelectedTreasureSources(),
			isActive: Stats.state.isRenormalize,
			dataType: 'renormalizeToggle',
		});

		const renderSourceTabs = (sources) => `<div class="tabs">
				<ul class="horizontal">
				${sources.map(source => Stats.RenderTab({
					title: FH.t('Boxes.Stats.SourceTitle.' + source),
					isActive: source === 'statsGuild' ? Stats.isSelectedGuildSources()
						: source === 'statsBoosts' ? Stats.isSelectedBoostSources()
						: Stats.state.source === source,
					dataType: 'selectSource',
					value: source
				})).join('')}
				</ul>
			</div>`;

		const chartTypes = ['line', 'delta'].map(it => Stats.RenderButton({
			name: FH.t('Boxes.Stats.BtnChartType.' + it),
			title: FH.t('Boxes.Stats.BtnChartTypeTitle.' + it),
			isActive: Stats.state.chartType === it,
			dataType: 'setChartType',
			disabled: Stats.isSelectedRewardSources(),
			value: it
		}));

		let moreOptions = ``;
		if (Stats.isSelectedGuildMemberSources() || Stats.isSelectedBoostSources()) {
			moreOptions = `<div class="option-era-dropdown" style="visibility:hidden">${Stats.RenderEraSwitchers()}</div>
			<div class="option-era-wrap text-center" style="visibility:hidden"><span class="btn-group">${btnSelectAllEra}${btnSelectMyEra}${Technologies.EraNames[FH.CurrentEraID + 1] ? btnSelectNextEra : ''}${FH.CurrentEraID > 2 ? btnSelectTwoLastEra : ''}${btnSelectAll}${btnSelectNoEra}</span></div>
			<div class="option-chart-type-wrap text-center">
				<span class="btn-group">${chartTypes.join('')}</span>
			</div>`;
		}
		else if (Stats.isSelectedRewardSources()) {
			const btnsRewardSelect = [
				'hidden_reward', //incidents
				'__event', //event rewards
				'battlegrounds_conquest', // Battlegrounds
				'guildExpedition', // Temple of Relics
				'guild_raids', //Quantum Incursion
				'pvp_arena', //PvP Arena
				'spoils_of_war', // Himeji Castle
				'diplomatic_gifts', //Space Carrier
				'autoAid', // Anything from aiding
				'shards', //Flying Island
			].map(it => Stats.RenderTab({
				title: FH.t('Boxes.Stats.Rewards.SourceTitle.' + it),
				isActive: Stats.state.rewardSource === it,
				dataType: 'setRewardSource',
				value: it,
			}));
	
			moreOptions =	`<div class="tabs option-2-reward-source">
								<ul class="horizontal">
									${btnsRewardSelect.join('')}
								</ul>
							</div>` +
							`<div class="datepicker"><button class="btn" id="StatsDatePicker">${Stats.formatRange()}</button></div>`;
		}
		else {
			moreOptions = `<div class="option-era-dropdown">
					${Stats.RenderEraSwitchers()}
				</div>
				<div class="option-era-wrap text-center">
					<strong>${FH.t('Boxes.Stats.Era')}:</strong> ${btnGroupByEra}<br>
					<span class="btn-group">
					${btnSelectAllEra}
					${btnSelectMyEra}
					${Technologies.EraNames[FH.CurrentEraID + 1] ? btnSelectNextEra : ''}
					${FH.CurrentEraID > 2 ? btnSelectTwoLastEra : ''}
					${btnSelectAll}
					${btnSelectNoEra}
					</span>
				</div>
				<div class="option-chart-type-wrap text-center">
					${btnGroupRenormalize}<br>
					<span class="btn-group">
					${chartTypes.join('')}
					</span>
				</div>`;
		}


		return renderSourceTabs(['statsTreasurePlayerD', 'statsBoosts', 'statsUnitsD', 'statsRewards', 'statsGuild'])
				+ (Stats.isSelectedGuildSources() ? renderSourceTabs(['statsTreasureClanD', ...Stats.guildMemberSources]) : '')
				+ (Stats.isSelectedBoostSources() ? renderSourceTabs(Object.keys(Stats.boostSources)) : '')
				+ moreOptions;
	},

	formatRange: ()=> {
		let text = undefined;
		let dateStart = moment(FH.Main.getCurrentDateTime()).subtract(10, 'days');
		let dateEnd = moment(FH.Main.getCurrentDateTime());

		if (Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null) {
			dateStart = moment(Stats.DatePickerFrom);
			dateEnd = moment(Stats.DatePickerTo);
		}

		if (dateStart.isSame(dateEnd)){
			text = `${dateStart.format(FH.t('Date'))}`;
		}
		else if (dateStart.year() !== (dateEnd.year())){
			text = `${dateStart.format(FH.t('Date'))}` + ' - ' + `${dateEnd.format(FH.t('Date'))}`;
		}
		else {
			text = `${dateStart.format(FH.t('DateShort'))}` + ' - ' + `${dateEnd.format(FH.t('Date'))}`;
		}

		if (Stats.DatePickerFrom == null && Stats.DatePickerTo == null) {
			text = FH.t('Boxes.Stats.DatePicker');
		}

		//console.log(dateStart,dateEnd);

		return text;
	},


	/**
	 * Dropdown for eras
	 *
	 * @returns {string}
	 */
	RenderEraSwitchers: () => {
		const ages = [
			'NoAge',
		].concat(Stats.PlayableEras);
		const selectedErasI18n = Stats.getSelectedEras().map(era => Technologies.Eras.hasOwnProperty(era) ? FH.t('Eras.' + Technologies.Eras[era]) : era).join(',');

		return `<div class="dropdown">
					<input type="checkbox" class="dropdown-checkbox" id="toggle-era-dropdown" data-type="eraSelectOpen" data-value="${Stats.state.eraSelectOpen ? 0 : 1}" ${Stats.state.eraSelectOpen ? ' checked' : ''}>
					<label class="dropdown-label game-cursor" for="toggle-era-dropdown" title="${selectedErasI18n}">
						${selectedErasI18n || 'Select Era'}
					</label>
					<span class="arrow"></span>
					<ul>
						${Stats.RenderCheckbox({
							name: 'Special', // TODO I18n
							dataType: 'toggleEra',
							value: 'special',
							isActive: !!Stats.state.eras.special
						})}
						${ages.map(it => Stats.RenderCheckbox({
							name: FH.t('Eras.' + Technologies.Eras[it]),
							dataType: 'toggleEra',
							value: it,
							isActive: !!Stats.state.eras[it]
						})).join('')}
					</ul>
				</div>`;
	},


	/**
	 * Render a checkbox
	 *
	 * @param name
	 * @param isActive
	 * @param dataType
	 * @param value
	 * @returns {string}
	 */
	RenderCheckbox: ({name, isActive, dataType, value}) => `<li>
		<label class="game-cursor">
			<input type="checkbox" data-type="${dataType}" data-value="${value}" class="filter-msg game-cursor" ${isActive ? 'checked' : ''}>${name}</label>
		</li>`,

	/**
	 * Render a checkbox (without list)
	 *
	 * @param name
	 * @param isActive
	 * @param dataType
	 * @param value
	 * @returns {string}
	 */
	RenderBox: ({name, isActive, disabled, dataType, value}) => `<label class="game-cursor${disabled ? ' hidden' : ''}">
			<input type="checkbox" data-type="${dataType}" data-value="${value}" class="filter-msg game-cursor" ${isActive ? 'checked' : ''}>${name}</label>`,


	/**
	 * Render a button
	 *
	 * @param name		Name
	 * @param isActive	Activated
	 * @param dataType	Typ
	 * @param value		Default Value
	 * @param title		Title for button
	 * @param disabled	Disabled button
	 * @returns {string}
	 */
	RenderButton: ({ name, isActive, dataType, value, title, disabled }) => `<button ${disabled ? 'disabled' : ''} class="btn btn-slim${!disabled && isActive ? ' btn-active' : ''} ${dataType}" data-type="${dataType}" data-value="${value}" title="${(title || '').replace(/"/g,'&quot;')}"><span>${name}</span></button>`,


	/**
	 * Render a tab
	 *
	 * @param isActive	Activated
	 * @param dataType	Typ
	 * @param value		Default Value
	 * @param title		Title for button
	 * @param disabled	Disabled button
	 * @returns {string}
	 */
	RenderTab: ({ isActive, dataType, value, title, disabled }) => `<li ${disabled ? 'disabled' : ''} class="${value} ${!disabled && isActive ? 'active' : ''}" data-type="${dataType}" data-value="${value}" title="${(title || '').replace(/"/g, '&quot;')}"><a><span>&nbsp;</span></a></li>`,


	/**
	 * Update charts
	 *
	 * @returns {Promise<void>}
	 */
	updateCharts: async (dates = null) => {
		dates = {s: Stats.DatePickerFrom, e: Stats.DatePickerTo};
		if (Stats.isSelectedUnitSources()) {
			return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed(await Stats.createUnitsSeries()));
		}

		if (Stats.isSelectedTreasureSources()) {
			if (Stats.state.isGroupByEra) {
				return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed(await Stats.createTreasureGroupByEraSeries()));
			} else {
				return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed(await Stats.createTreasureSeries()));
			}
		}

		if (Stats.isSelectedPlayerSources()) {
			if (Stats.state.isGroupByEra) {
				return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed(await Stats.createPlayerSourcesGroupByEraSeries()));
			} else {
				return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed(await Stats.createPlayerSourcesSeries()));
			}
		}

		if (Stats.isSelectedGuildMemberSources()) {
			return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed(await Stats.createGuildMemberSeries()));
		}

		if (Stats.isSelectedBoostSources()) {
			const data = await IndexDB.db.statsBoostsD.orderBy('date').toArray();
			const series = Stats.boostSources[Stats.state.source].map(boost => ({
				name: FH.t(/^(.*-)?(att|def)_boost_/.test(boost) ? 'Boxes.Productions.' + boost.replace(/^.*-/, '') : 'XPlan.Compare.Boost.' + boost),
				data: data.filter(it => it.boosts[boost] !== undefined).map(it => [+it.date, it.boosts[boost]]),
			})).filter(it => it.data.length);

			return await Stats.updateCommonChart(Stats.applyDeltaToSeriesIfNeed({series}));
		}

		if (Stats.isSelectedRewardSources) {
			return Stats.updateRewardCharts(await Stats.createRewardSeries());
		}
	},


	/**
	 * Unit series
	 *
	 * @returns {Promise<{series, pointFormat: string, footerFormat: string}>}
	 */
	createUnitsSeries: async () => {
		let data = null;

		if(Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null) {
			let days = (Stats.DatePickerTo - Stats.DatePickerFrom)/60/60/24/1000;

			let matchingDB = 'statsUnitsD';
			if (days <= IndexDB.GetKeepDays('hourlyStats'))
				matchingDB = 'statsUnitsH';

			data = await IndexDB.db[matchingDB].where('date').between(Stats.DatePickerFrom, Stats.DatePickerTo).sortBy('date');
		} 
		else
			data = await IndexDB.db.statsUnitsD.orderBy('date').toArray();

		const unitsTypes = data.reduce((acc, it) => {
			const unitIds = Object.keys(it.army);
			unitIds.forEach(it => acc[it] = true)
			return acc;
		}, {});

		const selectedEras = Stats.getSelectedEras();

		const filteredUnitIds = Object.keys(unitsTypes).filter(unitId => {
			const unitInfo = Unit.Types.find(it => it.unitTypeId == unitId);
			const unitEra = unitInfo && unitInfo.minEra;
			return selectedEras.includes(unitEra);
		});

		const series = filteredUnitIds.map(unitId => {
			const unitInfo = Unit.Types.find(it => it.unitTypeId == unitId) || {minEra: ''};
			const era = unitInfo.minEra;
			return {
				name: unitInfo.name,
				era: era ? FH.t('Eras.' + Technologies.Eras[era] + '.short') : '',
				unitId,
				unitUrl:srcLinks.get("/shared/unit_portraits/armyuniticons_50x50/armyuniticons_50x50_"+unitId+".jpg", true),
				data: data.map(({date, army}) => [
					+date,
					army[unitId] || 0
				])
			}
		});
		return {
			series,
		};
	},


	/**
	 *
	 * @returns {Promise<{series: {data, name: *}[]}>}
	 */
	createTreasureGroupByEraSeries: async () => {
		// todo: ggf gildenid abfangen
		let data = null;

		if(Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null){
			let days = (Stats.DatePickerTo - Stats.DatePickerFrom)/60/60/24/1000;

			let matchingDB = 'statsTreasureClanD';
			if (days <= IndexDB.GetKeepDays('hourlyStats'))
				matchingDB = 'statsTreasureClanH';

			data = await IndexDB.db[matchingDB].where('date').between(Stats.DatePickerFrom, Stats.DatePickerTo).sortBy('date');
		} 
		else
			data = await IndexDB.db.statsTreasureClanD.orderBy('date').toArray();

		const series = Stats.getSelectedEras().map(era => {
			return {
				name: FH.t('Eras.' + Technologies.Eras[era] + '.short'),
				// Group by era's resources
				data: data.map(({date, resources}) => [
					+date,
					Stats.ResMap[era].reduce((acc, resName) => acc + (resources[resName] || 0), 0)
				]),
			}
		});
		return {series};
	},


	/**
	 *
	 * @returns {Promise<{series, pointFormat: string, colors: *[], footerFormat: string}>}
	 */
	createTreasureSeries: async () => {
		const selectedEras = Stats.getSelectedEras();
		let data = null;

		if(Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null){
			let days = (Stats.DatePickerTo - Stats.DatePickerFrom)/60/60/24/1000;

			let matchingDB = 'statsTreasureClanD';
			if (days <= IndexDB.GetKeepDays('hourlyStats'))
				matchingDB = 'statsTreasureClanH';

			data = await IndexDB.db[matchingDB].where('date').between(Stats.DatePickerFrom, Stats.DatePickerTo).sortBy('date');
		} 
		else
			data = await IndexDB.db.statsTreasureClanD.orderBy('date').toArray();

		let colors;

		// Build color set - brighten each resource within an era from the era's base hue
		if (selectedEras.length > 1) {
			let colorIndex = 0;
			colors = [];
			selectedEras.forEach(era => {
				const hue = (colorIndex % 9) * 40; // spread 9 base hues across 360°
				colorIndex++;
				Stats.ResMap[era].forEach((it, index) => {
					const lightness = 45 + index * 5; // brighten each successive good
					colors.push(`hsl(${hue}, 70%, ${lightness}%)`);
				});
			});
		}

		const selectedResources = Stats.getSelectedEras()
			.map(it => Stats.ResMap[it])
			.reduce((acc, it) => acc.concat(it), []);

		const series = selectedResources.map(it => {
			const goodsData = (FH.Goods.Data[it] || {name: it})
			return {
				era: goodsData.era ? FH.t('Eras.' + Technologies.Eras[goodsData.era] + '.short') : '',
				goodsId: it,
				name: goodsData.name,
				data: data.map(({date, resources}) => {
					return [+date, resources[it] || 0];
				}),
			};
		});

		return {
			series,
			colors,
		};
	},

	/**
	 *
	 * @returns {Promise<{series: {data, name: *}[]}>}
	 */
	 createPlayerSourcesGroupByEraSeries: async () => {
		// todo: ggf gildenid abfangen
		let data = null;

		if(Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null){
			let days = (Stats.DatePickerTo - Stats.DatePickerFrom)/60/60/24/1000;

			let matchingDB = 'statsTreasurePlayerD';
			if (days <= IndexDB.GetKeepDays('hourlyStats'))
				matchingDB = 'statsTreasurePlayerH';

			data = await IndexDB.db[matchingDB].where('date').between(Stats.DatePickerFrom, Stats.DatePickerTo).sortBy('date');
		} 
		else
			data = await IndexDB.db.statsTreasurePlayerD.orderBy('date').toArray();

		const series = Stats.getSelectedEras().map(era => {
			return {
				name: FH.t('Eras.' + Technologies.Eras[era] + '.short'),
				// Group by era's resources
				data: data.map(({date, resources}) => [
					+date,
					Stats.ResMap[era].reduce((acc, resName) => acc + (resources[resName] || 0), 0)
				]),
			}
		});
		return {series};
	},


	/**
	 *
	 * @returns {Promise<{series, pointFormat: string, colors: *[], footerFormat: string}>}
	 */
	createPlayerSourcesSeries: async () => {
		const selectedEras = Stats.getSelectedEras();
		let data = null;

		if(Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null){
			let days = (Stats.DatePickerTo - Stats.DatePickerFrom)/60/60/24/1000;

			let matchingDB = 'statsTreasurePlayerD';
			if (days <= IndexDB.GetKeepDays('hourlyStats'))
				matchingDB = 'statsTreasurePlayerH';

			data = await IndexDB.db[matchingDB].where('date').between(Stats.DatePickerFrom, Stats.DatePickerTo).sortBy('date');
		} 
		else
			data = await IndexDB.db.statsTreasurePlayerD.orderBy('date').toArray();

		let colors;

		// Build color set - brighten each resource within an era from the era's base hue
		if (selectedEras.length > 1) {
			let colorIndex = 0;
			colors = [];
			selectedEras.forEach(era => {
				const hue = (colorIndex % 9) * 40;
				colorIndex++;
				Stats.ResMap[era].forEach((it, index) => {
					const lightness = 45 + index * 5;
					colors.push(`hsl(${hue}, 70%, ${lightness}%)`);
				});
			});
		}

		const selectedResources = Stats.getSelectedEras()
			.map(it => Stats.ResMap[it])
			.reduce((acc, it) => acc.concat(it), []);

		const series = selectedResources.map(it => {
			const goodsData = (FH.Goods.Data[it] || {name: it})
			return {
				era: goodsData.era ? FH.t('Eras.' + Technologies.Eras[goodsData.era] + '.short') : '',
				goodsId: it,
				name: goodsData.name,
				data: data.map(({date, resources}) => {
					return [+date, resources[it] || 0];
				}),
			};
		});

		return {
			series,
			colors,
		};
	},


	// Ranking points or won battles per guild member, sorted by latest value
	createGuildMemberSeries: async () => {
		const key = Stats.state.source === 'guildMemberBattles' ? 'b' : 's';
		const data = FH.Guild.ID ? await IndexDB.db.statsGuildMembersD.where('clanId').equals(FH.Guild.ID).sortBy('date') : [];
		const currentMembers = GuildMemberStat.db ? await GuildMemberStat.db.player.where({ deleted: 0 }).toArray() : [];

		const series = currentMembers.map(member => ({
			name: member.name,
			avatarUrl: member.avatar ? srcLinks.GetPortrait(member.avatar) : '',
			data: data.filter(it => it.members[member.player_id]).map(it => [+it.date, it.members[member.player_id][key]]),
		})).filter(it => it.data.length).sort((a, b) => b.data.at(-1)[1] - a.data.at(-1)[1]);

		return {
			series,
			colors: series.map((it, index) => `hsl(${(index * 137.5) % 360}, 65%, 55%)`),
		};
	},


	/**
	 * Calculate diff between points and use it as 'y', change chartType to 'bar'
	 *
	 * @param series
	 * @param args
	 * @returns {{series: *, chartType: (string)}}
	 */
	applyDeltaToSeriesIfNeed: ({series, ...args}) => {
		let chartType = Stats.state.chartType || 'line';
		const isNegativeValuesAllowed = !Stats.isSelectedGBGSources();

		if (chartType === 'delta') {
			chartType = 'column';
			series = series.map(s => {
				if (isNegativeValuesAllowed) {
					s.data = s.data.map((it, index, array) => [it[0], index > 0 ? ((it[1] || 0) - (array[index - 1][1] || 0)) : 0]);
				} else {
					s.data = s.data.map((it, index, array) => [it[0], index > 0 ? Math.max(0, ((it[1] || 0) - (array[index - 1][1] || 0))) : 0]);
				}
				s.data = s.data.filter(it => it[1] !== 0);
				return s;
			});
			series = series.filter(s => (s.data?.length | 0) > 0);
		} else if (Stats.state.isRenormalize && (Stats.isSelectedPlayerSources() || Stats.isSelectedTreasureSources())) {
			series = series.map(s => {
				let vals = s.data.map(x=>x[1])
				let min = Math.min(...vals);
				let max = Math.max(...vals);
				let range = max - min;
				s.data = s.data.map(it => [it[0], max==0 ? 1 : (it[1]) / max]);
				return s;
			});
		}

		return {
			...args,
			series,
			chartType
		}
	},


	/**
	 * Human readable
	 * e.g. 5123 => 5k, 2123 => 2.1k
	 *
	 * @param n
	 * @returns {string}
	 */
	kilos: (n) => (n / 1000).toFixed(Math.abs(n) < 5000 ? 1 : 0) + 'k',


	/**
	 * Get shortname
	 * e.g shortEraName('BronzeAge'); => 'BA'
	 *
	 * @param eraId
	 * @returns {void | string | *}
	 */
	shortEraName: (eraId) => eraId.replace(/([^A-Z])/g, ''),


	/**
	 * Add alpha to any CSS color string (hex, hsl, rgb)
	 *
	 * @param color
	 * @param alpha  0–1
	 * @returns {string}
	 */
	colorWithAlpha: (color, alpha) => {
		if (color.startsWith('hsl('))
			return color.replace('hsl(', 'hsla(').replace(')', `, ${alpha})`);
		if (color.startsWith('rgb('))
			return color.replace('rgb(', 'rgba(').replace(')', `, ${alpha})`);
		// hex #rrggbb or #rgb — append two-digit alpha
		if (color.startsWith('#'))
			return color + Math.round(alpha * 255).toString(16).padStart(2, '0');
		return color;
	},


	/**
	 * "toggle all" legend entry that hides/shows everything at once
	 *
	 * @param allHidden
	 * @returns {string}
	 */
	renderToggleAllLegendItem: (allHidden) => {
		const state = allHidden ? 'stats-legend-hidden' : '';
		return `<div class="stats-legend-item stats-legend-toggleall ${state} clickable" data-toggleall="1">
			<span class="stats-legend-label"><img class="show-entity" src="${ FH.extUrl + 'images/hud/open-eye.png'}"></span>
		</div>`;
	},


	/**
	 * Update chart
	 *
	 * @param series
	 * @param colors
	 * @param chartType
	 * @returns {Promise<void>}
	 */
	updateCommonChart: async ({series, colors, chartType}) => {
		const title = FH.t('Boxes.Stats.SourceTitle.' + Stats.state.source);
		const isColumn = chartType === 'column';

		const defaultColors = [
			'#62a2df','#434357','#8ecf70','#db9255','#7478c7',
			'#d35572','#d4c33e','#2b908f','#d15959','#7acfc8'
		];
		const palette = colors || defaultColors;

		// Map series to Chart.js datasets; data is [[timestamp, value], ...]
		const datasets = series.map((s, i) => {
			const color = palette[i % palette.length];
			return {
				label: s.name,
				data: s.data.map(([x, y]) => ({x, y})),
				borderColor: color,
				backgroundColor: isColumn ? color : Stats.colorWithAlpha(color, 0.2),
				borderWidth: isColumn ? 0 : 1.5,
				barThickness: isColumn ? 3 : undefined,
				pointRadius: 0,
				pointHoverRadius: 4,
				fill: false,
				// custom metadata for tooltip and legend
				_meta: { era: s.era, goodsId: s.goodsId, unitUrl: s.unitUrl, avatarUrl: s.avatarUrl },
			};
		});

		const isSharedTooltip = series.length <= 8 ||
			series.every(x => x.era !== undefined && x.era === series[0].era);

		// Destroy previous instance and clear UI elements
		if (Stats._chartInstance) {
			Stats._chartInstance.destroy();
			Stats._chartInstance = null;
		}
		$('#statsLegend').empty();
		$('#statsTooltip').hide();
		$('#statsTitle').text(title);
		$('#statsBody').removeClass('stats-doughnut');

		const ctx = document.getElementById('statsChart');
		if (!ctx) return;

		ctx.style.maxHeight = '';

		const htmlLegendPlugin = {
			id: 'htmlLegend',
			afterUpdate(chart) {
				const container = document.getElementById('statsLegend');
				if (!container) return;

				const items = chart.options.plugins.legend.labels.generateLabels(chart);
				const allHidden = items.length > 0 && items.every(item => item.hidden);

				container.innerHTML = Stats.renderToggleAllLegendItem(allHidden) + items.map(item => {
					const hidden = item.hidden ? 'stats-legend-hidden' : '';
					const meta = chart.data.datasets[item.datasetIndex]?._meta || {};
					const img = meta.unitUrl
						? `<img src="${meta.unitUrl}" class="stats-legend-img">`
						: meta.avatarUrl
							? `<img src="${meta.avatarUrl}" class="stats-legend-img">`
							: '';
					return `<div class="stats-legend-item ${hidden} clickable" data-index="${item.datasetIndex}">
						<span class="stats-legend-swatch" style="background:${item.strokeStyle};border-color:${item.strokeStyle};"></span>
						${img}
						<span class="stats-legend-label">${item.text}</span>
					</div>`;
				}).join('');

				const toggleAllEl = container.querySelector('[data-toggleall]');
				if (toggleAllEl) {
					toggleAllEl.addEventListener('click', () => {
						const nowHidden = !allHidden;
						chart.data.datasets.forEach((_, i) => {
							chart.getDatasetMeta(i).hidden = nowHidden;
						});
						chart.update();
					});
				}

				container.querySelectorAll('.stats-legend-item[data-index]').forEach(el => {
					el.addEventListener('click', () => {
						const index = Number(el.dataset.index);
						const meta = chart.getDatasetMeta(index);
						meta.hidden = !meta.hidden;
						el.classList.toggle('stats-legend-hidden');
						chart.update();
					});
				});
			}
		};

		Stats._lastSeries = series;

		Stats._chartInstance = new Chart(ctx, {
			type: isColumn ? 'bar' : 'line',
			data: { datasets },
			options: {
				animation: false,
				responsive: true,
				maintainAspectRatio: true,
				layout: {
					padding: { top: 30, bottom: 50 }
				},
				plugins: {
					title: {
						display: false,
					},
					legend: {
						display: false,
					},
					tooltip: {
						enabled: false,
						mode: isSharedTooltip ? 'index' : 'nearest',
						intersect: false,
						external: ({chart, tooltip}) => {
							const el = document.getElementById('statsTooltip');
							if (!el) return;

							if (tooltip.opacity === 0) {
								el.style.display = 'none';
								return;
							}

							const dateTitle = tooltip.dataPoints?.length
								? moment(tooltip.dataPoints[0].parsed.x).format(FH.t('Date'))
								: '';

							const rows = (tooltip.dataPoints || []).map(item => {
								const ds = item.dataset;
								const meta = ds._meta || {};
								const color = ds.borderColor;
								const val = item.parsed.y;
								const era = meta.era ? `${meta.era}:` : '';
								const img = meta.unitUrl
									? `<img src="${meta.unitUrl}" class="stats-tooltip-img">`
									: meta.avatarUrl
										? `<img src="${meta.avatarUrl}" class="stats-tooltip-img">`
										: meta.goodsId
											? `<span class="goods-sprite sprite-50 ${meta.goodsId}"></span>`
											: '';
								return `<li class="flex between">
									<span class="legend">${img} <span class="stats-tooltip-swatch" style="background:${color};"></span> ${era} ${ds.label}:</span>
									<b>${FH.HTML.Format(val)}</b>
								</li>`;
							});

							el.innerHTML = `<div class="stats-tooltip-title">${dateTitle}</div>
								<ul class="simpleList">${rows.join('')}</ul>`;

							// Position relative to the chart canvas
							const canvasRect = chart.canvas.getBoundingClientRect();
							const bodyRect = document.body.getBoundingClientRect();
							const statsRect = document.getElementById('stats')?.getBoundingClientRect() || bodyRect;

							let left = canvasRect.left - statsRect.left + tooltip.caretX + 12;
							let top = canvasRect.top - statsRect.top + tooltip.caretY;

							el.style.display = 'block';

							// Prevent overflowing
							if (left + el.offsetWidth > statsRect.width) 
								left = canvasRect.left - statsRect.left + tooltip.caretX - el.offsetWidth - 12;
							
							if (top + el.offsetHeight > (statsRect.height - 70)) {
								top = top - ((top + el.offsetHeight) - (statsRect.height - 70));
								if (top < 60) top = 60;
							}

							el.style.left = left + 'px';
							el.style.top = top + 'px';
						},
					},
					zoom: {
						pan: { enabled: true, mode: 'x' },
						zoom: {
							wheel: { enabled: true },
							pinch: { enabled: true },
							mode: 'x',
						},
					},
				},
				scales: {
					x: {
						type: 'time',
						time: {
							tooltipFormat: FH.t('Date'),
						},
					},
					y: {
						stacked: isColumn,
						ticks: {
							callback: (val) => Math.abs(val) >= 1000 ? Stats.kilos(val) : +val.toFixed(3),
						},
					},
				},
			},
			plugins: [htmlLegendPlugin],
		});
	},


	/**
	 * Create series
	 *
	 * @returns {Promise<{series: [{data: this, name: string}], title: string}>}
	 */
	createRewardSeries: async () => {
		const {rewardSource} = Stats.state;		
		let data = null;

		if(Stats.DatePickerFrom !== null && Stats.DatePickerTo !== null){
			data = await IndexDB.db.statsRewards.where('date').between(Stats.DatePickerFrom, Stats.DatePickerTo).sortBy('date');
		} 
		else
			data = await IndexDB.db.statsRewards.orderBy('date').toArray();

		const rewardTypes = await IndexDB.db.statsRewardTypes.toArray();
		const groupedByRewardSource = {};

		data.forEach(it => {
            let type = it.type;
            if (/event/i.test(type)) {
                type = '__event';
            }
			groupedByRewardSource[type] = groupedByRewardSource[type] || {};
			groupedByRewardSource[type][it.reward] = groupedByRewardSource[type][it.reward] || 0;
			groupedByRewardSource[type][it.reward]++;
		});

		const seriesMapBySource = groupedByRewardSource[rewardSource] || {};
		let serieData = Object.keys(seriesMapBySource).map(it => {
			const rewardInfo = (rewardTypes.find(r => r.id === it) || {name: it});
			const iconClass = "";
			//if (rewardInfo.type === 'unit') {
			//	iconClass = `unit_icon ${rewardInfo.subType}" style="background-image:url('${srcLinks.get("/shared/unit_portraits/armyuniticons_50x50/armyuniticons_50x50_"+rewardInfo.subType+".jpg", true)}')`;
			//	console.log(rewardInfo)
			//} 
			// Asset image if not unit
			let pointImage = '';
			let url = '';
			let text = '';
			let amount = seriesMapBySource[it] || 1;
			if (Stats.rewardSourcesGroupedByType.includes(rewardSource) && rewardInfo.type == "resource" && rewardInfo.subType) {
				return {
					iconClass,
					pointImage: `<img src="${srcLinks.getReward(Stats.goodsSubTypes.includes(rewardInfo.subType) ? rewardInfo.subType : (rewardInfo.iconAssetName || rewardInfo.subType))}" />`,
					name: FH.Goods.Data?.[rewardInfo.subType]?.name || rewardInfo.subType,
					y: amount * (rewardInfo.amount || 1)
				};
			}
			if (rewardInfo.type == "resource" && Stats.goodsSubTypes.includes(rewardInfo.subType)) rewardInfo.type="good";
			switch (rewardInfo.type) {
				case 'unit':
					if (rewardInfo.subType == "rogue") {
						url	= srcLinks.get("/shared/unit_portraits/armyuniticons_50x50/armyuniticons_50x50_rogue.jpg", true);
						text = rewardInfo.name;
					} else {
						url = srcLinks.get("/shared/gui/pvp_arena/hud/pvp_arena_icon_army.png",true);
						text = rewardInfo.amount + " " + (rewardInfo.amount > 1 ? FH.t("General.Units"):FH.t("General.Unit"));
					}
					pointImage = `<img src="${url}" />`
					//console.log(rewardInfo)
					return {
						iconClass,
						pointImage,
						name: text,
						y: amount
					};
				case 'good':
					url = srcLinks.get("/shared/icons/goods/goods.png",true);
					text = rewardInfo.amount + " " + (rewardInfo.amount > 1 ? FH.t("General.Goods"):FH.t("General.Good"));

					pointImage = `<img src="${url}" />`
					return {
						iconClass,
						pointImage,
						name: text,
						y: amount
					};
				default:
					url = '';
					if ((rewardInfo.iconAssetName || rewardInfo.assembledReward && rewardInfo.assembledReward.iconAssetName)) {
						const icon = rewardInfo?.assembledReward?.iconAssetName || rewardInfo?.assembledReward?.subType ||  rewardInfo.iconAssetName;
						url = srcLinks.getReward(icon);
						//fix for fragment missing images for buildings
						if (rewardInfo.type == 'good' && rewardInfo.iconAssetName == 'random_goods' && rewardInfo.subType) {
							url = srcLinks.get(`/shared/icons/reward_icons/reward_icon_random_goods.png`, true);
						}
					} else if (rewardInfo.type == 'building' && rewardInfo.subType) {
							url = srcLinks.getBuilding(rewardInfo.subType);
					}
					if (url) {
						pointImage = `<img src="${url}">`
					}
					return {
						iconClass,
						pointImage,
						name: rewardInfo.name,
						y: amount
					};
			}

		})
		let i=0;
		while (i<serieData.length) {
			let x = serieData.findIndex((it,j) => j > i && it.name == serieData[i].name)
			if (x>=1) {
				serieData[i].y+=serieData[x].y;
				serieData.splice(x,1);
			} else {
				i+=1;
			}
		} 

		serieData = serieData.sort((a, b) => b.y - a.y);

		if (Stats.state.filter !="") {
			serieData = serieData.filter( a => a.name.toLowerCase().includes(Stats.state.filter.toLowerCase()))
		}


		return {
			title: FH.t('Boxes.Stats.Rewards.SourceTitle.' + rewardSource),
			series: [{
				name: rewardSource,
				data: serieData
			}]
		}
	},


	/**
	 * Update reward chart
	 *
	 * @param series
	 * @param title
	 */
	updateRewardCharts: ({series, title}) => {
		// series[0].data is [{name, y, pointImage, iconClass}, ...]
		const serieData = series[0]?.data || [];

		// Destroy previous instance and clear UI elements
		if (Stats._chartInstance) {
			Stats._chartInstance.destroy();
			Stats._chartInstance = null;
		}
		$('#statsLegend').empty();
		$('#statsTooltip').hide();
		$('#statsTitle').text(title);
		$('#statsBody').addClass('stats-doughnut');

		const ctx = document.getElementById('statsChart');
		if (!ctx) return;

		ctx.style.maxHeight = '550px';

		const total = serieData.reduce((acc, d) => acc + d.y, 0);

		const defaultColors = [
			'#62a2df','#434357','#8ecf70','#db9255','#7478c7',
			'#d35572','#d4c33e','#2b908f','#d15959','#7acfc8'
		];

		const htmlLegendPlugin = {
			id: 'htmlLegend',
			afterUpdate(chart) {
				const container = document.getElementById('statsLegend');
				if (!container) return;

				const dataset = chart.data.datasets[0];
				const meta = chart.getDatasetMeta(0);
				const allHidden = meta.data.length > 0 && meta.data.every(point => point?.hidden);

				container.innerHTML = Stats.renderToggleAllLegendItem(allHidden) + chart.data.labels.map((label, i) => {
					const color = dataset.backgroundColor[i] || '#ccc';
					const hidden = meta.data[i]?.hidden ? 'stats-legend-hidden' : '';
					const pointImage = dataset._pointImages?.[i] || '';
					const pct = total > 0 ? ((serieData[i].y / total) * 100).toFixed(1) : 0;
					return `<span class="stats-legend-item ${hidden} clickable" data-index="${i}">
						<span class="stats-legend-swatch" style="background:${color};"></span>
						${pointImage ? `<span class="stats-legend-img">${pointImage}</span>` : ''}
						<span class="stats-legend-label">${label}: ${FH.HTML.Format(serieData[i].y)} (${pct}%)</span>
					</span>`;
				}).join('');

				const toggleAllEl = container.querySelector('[data-toggleall]');
				if (toggleAllEl) {
					toggleAllEl.addEventListener('click', () => {
						const nowHidden = !allHidden;
						chart.getDatasetMeta(0).data.forEach(point => {
							point.hidden = nowHidden;
						});
						chart.update();
					});
				}

				container.querySelectorAll('.stats-legend-item[data-index]').forEach(el => {
					el.addEventListener('click', () => {
						const index = Number(el.dataset.index);
						const pointMeta = chart.getDatasetMeta(0).data[index];
						pointMeta.hidden = !pointMeta.hidden;
						el.classList.toggle('stats-legend-hidden');
						chart.update();
					});
				});
			}
		};

		Stats._chartInstance = new Chart(ctx, {
			type: 'doughnut',
			data: {
				labels: serieData.map(d => d.name),
				datasets: [{
					data: serieData.map(d => d.y),
					backgroundColor: serieData.map((_, i) => defaultColors[i % defaultColors.length]),
					borderColor: '#222',
    				borderWidth: 0.5,
					_pointImages: serieData.map(d => d.pointImage || ''),
				}],
			},
			options: {
				animation: false,
				responsive: true,
				maintainAspectRatio: false,
				layout: {
					padding: 20,
				},
				plugins: {
					title: {
						display: false,
					},
					legend: {
						display: false,
					},
					tooltip: {
						enabled: false,
						external: ({chart, tooltip}) => {
							const el = document.getElementById('statsTooltip');
							if (!el) return;

							if (tooltip.opacity === 0) {
								el.style.display = 'none';
								return;
							}

							const item = tooltip.dataPoints?.[0];
							if (!item) return;

							const index = item.dataIndex;
							const dataset = chart.data.datasets[0];
							const label = chart.data.labels[index];
							const val = item.parsed;
							const pct = total > 0 ? ((val / total) * 100).toFixed(1) : 0;
							const pointImage = dataset._pointImages?.[index] || '';
							const color = dataset.backgroundColor[index] || '#ccc';

							el.innerHTML = `<div class="stats-tooltip-title">
									<span class="stats-tooltip-swatch" style="background:${color};"></span>
									${pointImage}
									<span>${label}</span>
								</div>
								<div class="stats-tooltip-value"><b>${val}</b> (${pct}%)</div>`;

							const canvasRect = chart.canvas.getBoundingClientRect();
							const statsRect = document.getElementById('stats')?.getBoundingClientRect() || document.body.getBoundingClientRect();

							let left = canvasRect.left - statsRect.left + tooltip.caretX + 12;
							let top = canvasRect.top - statsRect.top + tooltip.caretY;

							el.style.display = 'block';

							if (left + el.offsetWidth > statsRect.width) {
								left = canvasRect.left - statsRect.left + tooltip.caretX - el.offsetWidth - 12;
							}

							el.style.left = left + 'px';
							el.style.top = top + 'px';
						},
					},
				},
			},
			plugins: [htmlLegendPlugin],
		});
	},


	/**
	 * Get ereas
	 *
	 * @returns {string[]}
	 */
	getSelectedEras: () => {
		const selectedEras = Object.keys(Stats.state.eras).filter(it => Stats.state.eras[it]);
		// preserv order or era, filter again using ResMap keys
		return Object.keys(Stats.ResMap).filter(era => selectedEras.includes(era));
	},


	/**
	 * @param {Array} series - { name, data }
	 * @param {string} filename
	 */
	exportCSV: (series, filename) => {
		if (!series || !series.length) return;
		let normalise = (points) => Array.isArray(points) ? { x: points[0], y: points[1] } : points;

		let allTimestamps = [...new Set(series.flatMap(s => s.data.map(points => normalise(points).x)))];
		allTimestamps.sort((a, b) => a - b);

		let headers = ['"DateTime"', ...series.map(s => `"${s.name || s.label || ''}"`)];

		// 1 row per timestamp
		let rows = allTimestamps.map(timestamp => {
			let date = moment(timestamp).format('YYYY-MM-DD HH:mm:ss');
			let values = series.map(s => {
				let points = s.data.find(p => normalise(p).x === timestamp);
				return points !== undefined ? normalise(points).y : '';
			});
			return ['"'+date+'"', ...values].join(';');
		});

		let csv = [headers.join(';'), ...rows].join('\n');
		let blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
		let url = URL.createObjectURL(blob);
		let a = document.createElement('a');
		a.href = url;
		a.download = filename || 'export.csv';
		a.click();
		URL.revokeObjectURL(url);
	},




	/* Handlers */
	HandlePlayerLeaderboard: async (r) => {
		if (!Array.isArray(r)) {
			return;
		}
		const players = r.reduce((acc, it) => {
			acc[it.player.player_id] = {
				id: it.player.player_id,
				n: it.negotiationsWon || 0,
				b: it.battlesWon || 0,
				r: it.rank || 1
			};
			return acc;
		}, {});
		const timeNow = FH.Main.getCurrentDate();

		await IndexDB.getDB();

		await IndexDB.db.statsGBGPlayers.add({
			date: timeNow,
			players
		});

		const playersForCache = r.map(({ player }) => ({
			id: player.player_id,
			name: player.name,
			avatar: player.avatar,
			date: timeNow
		}));
		await IndexDB.db.statsGBGPlayerCache.bulkPut(playersForCache);		
    },

	addReward: async (type,amount,reward) => {
		//console.log(`add ${type} -  ${reward}: ${amount}`);
		IndexDB.db.statsRewards.add({
			date: FH.Main.getCurrentDate(),
			type: type,
			amount: amount,
			reward: reward
		}).catch(error => {
			if (error.inner.name == "ConstraintError") {
				setTimeout(()=>{Stats.addReward(type,amount,reward)},1) //retry if two rewards came in "at the same time"
			} else {
				console.log(error)
			}
		});
	},



	// opened from the guildfights leaderboard 
	ShowGBGCharts: async () => {
		if (!GuildFights.CurrentGBGRound) return;

		if ($('#StatsGBG').length === 0) {
			FH.HTML.Box({
				id: 'StatsGBG',
				title: FH.t('Boxes.GuildFights.Stats.Title'),
				auto_close: true,
				dragdrop: true,
				minimize: true,
				settings: Stats.ShowGBGStatsSettings,
			});

			$('#StatsGBG').on('click', '#StatsGBGclose', () => {
				if (GuildFights.Chart) {
					GuildFights.Chart.destroy();
					GuildFights.Chart = null;
				}
				if (Stats.gbgPlayersChart) {
					Stats.gbgPlayersChart.destroy();
					Stats.gbgPlayersChart = null;
				}
			});
		}
		else {
			FH.HTML.CloseOpenBox('StatsGBG');
			return;
		}

		FH.HTML.AddCssFile('stats');
		await FH.helper.loadChartJS();

		$('#StatsGBGBody').html(`
			<div class="tabs">
				<ul class="horizontal dark-bg">
					<li class="gbg-tab-guilds active" data-gbgtab="guilds"><span>${FH.t('Boxes.GuildFights.Stats.TabGuilds')}</span></li>
					<li class="gbg-tab-players" data-gbgtab="players"><span>${FH.t('Boxes.GuildFights.Stats.TabPlayers')}</span></li>
				</ul>
			</div>
			<div id="StatsGBGTabGuilds"></div>
			<div id="StatsGBGTabPlayers" style="display:none;"></div>
		`);

		$('#StatsGBGBody').on('click', '[data-gbgtab]', function () {
			$('#StatsGBGBody li').removeClass('active');
			$('#StatsGBGTabGuilds, #StatsGBGTabPlayers').hide();

			let tab = $(this).data('gbgtab');
			$(this).addClass('active');

			$('#StatsGBG-settings').toggle(tab === 'guilds');

			if (tab === 'guilds') {
				$('#StatsGBGTabGuilds').show();

				if (Stats.gbgForecast.dirty) {
					Stats.gbgForecast.dirty = false;
					Stats.buildGBGGuildsChart();
				}
			} else {
				$('#StatsGBGSettingsBox').remove();
				$('#StatsGBGTabPlayers').show();
				if (!Stats.gbgPlayersChart)
					Stats.buildGBGPlayersChart();
			}
		});

		Stats.buildGBGGuildsChart();
	},


	/**
	 * Settings of GBG Stats box
	 */
	ShowGBGStatsSettings: () => {
		let c = [],
			available = Stats.gbgForecast.available,
			columns = Stats.gbgTooltipColumns;

		let column = (key, label, fixed) => `<p><input id="StatsGBGCol-${key}" name="StatsGBGCol-${key}" class="gbg-tooltip-column" data-column="${key}" value="1" type="checkbox"${fixed || columns.includes(key) ? ' checked="checked"' : ''}${fixed ? ' disabled' : ''} />
			<label for="StatsGBGCol-${key}">${FH.t(label)}</label></p>`;

		c.push(`<p><input id="StatsGBGForecast" name="StatsGBGForecast" value="1" type="checkbox"${Stats.gbgForecast.enabled ? ' checked="checked"' : ''}${available ? '' : ' disabled'} />
			<label for="StatsGBGForecast">${FH.t('Boxes.GuildFights.Stats.Forecast')}</label></p>`);
		c.push(`<p class="text-smaller">${FH.t(available ? 'Boxes.GuildFights.Stats.ForecastDesc' : 'Boxes.GuildFights.Stats.ForecastNoData')}</p>`);

		c.push('<hr>');
		c.push(`<p>${FH.t('Boxes.GuildFights.Stats.TTColumns')}</p>`);
		c.push(column('guild', 'General.Guild', true));
		c.push(column('points', 'Boxes.GuildFights.Stats.TTPoints', true));
		c.push(column('behind', 'Boxes.GuildFights.Stats.TTBehind', false));
		c.push(column('ahead', 'Boxes.GuildFights.Stats.TTAhead', false));
		c.push(column('rate', 'Boxes.GuildFights.Stats.TTRate', false));

		c.push(`<p><button onclick="Stats.SaveGBGStatsSettings()" class="btn saveSettings">${FH.t('Boxes.GuildFights.SaveSettings')}</button></p>`);

		$('#StatsGBGSettingsBox').html(c.join(''));
	},


	SaveGBGStatsSettings: () => {
		let forecast = $('#StatsGBGForecast').is(':checked'),
			rebuild = forecast !== Stats.gbgForecast.enabled;

		Stats.gbgForecast.enabled = forecast;
		FH.Storage.setItem('StatsGBGForecast', forecast ? '1' : '0');

		Stats.gbgTooltipColumns = $('#StatsGBGSettingsBox .gbg-tooltip-column:checked:not(:disabled)').map((i, el) => $(el).data('column')).get();
		FH.Storage.setItem('StatsGBGTooltipColumns', Stats.gbgTooltipColumns.join(','));

		$('#StatsGBGSettingsBox').remove();

		// the tooltip reads the columns on every hover, only the forecast needs new chart data
		if (!rebuild) return;

		// sizing a chart in a hidden tab goes wrong, so let the tab rebuild it instead
		if ($('#StatsGBGTabGuilds').is(':visible')) Stats.buildGBGGuildsChart();
		else Stats.gbgForecast.dirty = true;
	},


	/**
	 * Render the guild progression chart into #StatsGBGTabGuilds
	 */
	buildGBGGuildsChart: async () => {
		let entries = await GuildFights.db.guildHistory.where('gbground').equals(GuildFights.CurrentGBGRound).sortBy('time');

		let guilds = new Map();
		for (let e of entries) {
			for (let g of e.guilds) 
				guilds.set(g.id, g.name);
		}

		let guildColors = {};
		if (GuildFights.SortedColors && GuildFights.MapData?.battlegroundParticipants) {
			for (let participant of GuildFights.MapData.battlegroundParticipants) {
				let color = GuildFights.SortedColors.find(x => x.id === participant.participantId);
				if (color) {
					guildColors[participant.clan.id] = color.main;
				}
			}
		}

		let datasets = [...guilds.entries()].map(([guildId, name]) => {
			let color = guildColors[guildId] ?? null;

			return {
				label: FH.HTML.escapeHtml(name),
				guildId: guildId,
				borderColor: color,
				backgroundColor: color,
				borderWidth: 1.5,
				spanGaps: true,
				data: entries.map(snapshot => {
					let guild = snapshot.guilds.find(x => x.id === guildId);
					if (!guild) return null;
					return {
						x: snapshot.time * 1000,
						y: guild?.points ?? null,
					};
				}),
			};
		});

		let canvas = document.createElement('canvas');
		canvas.width = 1050;
		canvas.height = 450;
		$('#StatsGBGTabGuilds').empty().append(canvas)
			.append($('<div id="GBGGuildsTooltip" class="chartTooltip" style="display:none;" />'))
			.append($('<div id="GBGGuildsLegend" class="chartLegend dark-bg p5 text-center" />'))
			.append($(`<button class="btn btn-slim exportData" onclick="Stats.exportCSV(Stats._lastGBGGuildsSeries, &apos;gbg-guilds-${moment().format('YYYY-MM-DD')}.csv&apos;)">CSV</button>`));

		if (GuildFights.Chart) GuildFights.Chart.destroy();
		// export stays factual, the projected points are appended afterwards
		Stats._lastGBGGuildsSeries = datasets.map(ds => ({ name: ds.label, data: ds.data.slice() }));

		let forecast = Stats.getGBGForecast(entries),
			forecastFrom = 0,
			lastX = entries.length ? entries[entries.length - 1].time : 0;

		Stats.gbgForecast.available = forecast !== null;
		// the tooltip reads the rates from here, they exist even with the forecast switched off
		Stats._lastGBGForecast = forecast;
		Stats._lastGBGRates = Stats.getGBGRateSeries(entries);

		if (forecast && Stats.gbgForecast.enabled) {
			forecastFrom = entries.length;
			lastX = forecast.marks[forecast.marks.length - 1];

			for (let ds of datasets) {
				let projected = forecast.points[ds.guildId];

				// keep every dataset the same length so the shared tooltip stays aligned
				forecast.marks.forEach((time, i) => {
					ds.data.push({ x: time * 1000, y: projected?.values[i] ?? null, forecast: true });
				});

				ds.segment = { borderDash: ctx => ctx.p1DataIndex >= forecastFrom ? [6, 4] : undefined };
			}
		}

		// hourly labels get unreadable beyond a few days, and a full round spans eleven
		let firstX = entries.length ? entries[0].time : lastX,
			xUnit = lastX - firstX > 3 * 86400 ? 'day' : 'hour';

		let guildsHtmlLegendPlugin = {
			id: 'htmlLegend',
			afterUpdate(chart) {
				let container = document.getElementById('GBGGuildsLegend');
				if (!container) return;

				let items = chart.options.plugins.legend.labels.generateLabels(chart);
				let allHidden = items.length > 0 && items.every(item => item.hidden);

				container.innerHTML = Stats.renderToggleAllLegendItem(allHidden) + items.map(item => {
					let hidden = item.hidden ? 'stats-legend-hidden' : '';

					return `<div class="stats-legend-item ${hidden} clickable" data-index="${item.datasetIndex}">
						<span class="stats-legend-swatch" style="background:${item.strokeStyle};border-color:${item.strokeStyle};"></span>
						<span class="stats-legend-label">${item.text}</span>
					</div>`;
				}).join('');

				let toggleAllEl = container.querySelector('[data-toggleall]');
				if (toggleAllEl) {
					toggleAllEl.addEventListener('click', () => {
						let nowHidden = !allHidden;
						chart.data.datasets.forEach((_, i) => {
							chart.getDatasetMeta(i).hidden = nowHidden;
						});
						chart.update();
					});
				}

				container.querySelectorAll('.stats-legend-item[data-index]').forEach(el => {
					el.addEventListener('click', () => {
						let index = Number(el.dataset.index);
						let meta = chart.getDatasetMeta(index);
						meta.hidden = !meta.hidden;
						el.classList.toggle('stats-legend-hidden');
						chart.update();
					});
				});
			}
		};

		// default positioners sit on the hovered points, which parks the tooltip wherever the
		// lines happen to run - this one keeps it with the cursor
		Chart.Tooltip.positioners.cursor = function (items, eventPosition) {
			return eventPosition ?? Chart.Tooltip.positioners.average.call(this, items);
		};

		GuildFights.Chart = new Chart(canvas, {
			type: 'line',
			data: { datasets: datasets },
			options: {
				animation: false,
				color: '#ccc',
				interaction: {
					mode: 'index',
					intersect: false,
				},
				pointRadius: 0.5,
				pointHitRadius: 5,
				scales: {
					x: {
						type: 'time',
						time: {
							unit: xUnit,
							displayFormats: { hour: 'dd, HH:mm', day: 'dd, DD.MM' }
						},
						ticks: { maxRotation: 45 }
					},
					y: { beginAtZero: false }
				},
				plugins: {
					legend: {
						display: false,
						labels: { }
					},
					tooltip: {
						enabled: false,
						position: 'cursor',
						external: ({ chart, tooltip }) => Stats.showGBGGuildsTooltip(chart, tooltip),
					},
					zoom: {
						pan: { enabled: true, mode: 'x' },
						zoom: {
							wheel: { enabled: true },
							pinch: { enabled: true },
							mode: 'x',
						},
					},
				},
			},
			plugins: [guildsHtmlLegendPlugin]
		});
	},


	/**
	 * Tooltip of the victory points chart: one row per guild, ranked by points. Which of
	 * the optional columns are shown is up to the player, see gbgTooltipColumns. The rate
	 * column belongs to the hovered point, so it moves along the chart with the cursor.
	 */
	showGBGGuildsTooltip: (chart, tooltip) => {
		let el = document.getElementById('GBGGuildsTooltip');
		if (!el) return;

		// ranked high to low, so a row's neighbours are the guilds above and below it
		let rows = (tooltip.dataPoints ?? []).filter(p => p.parsed.y !== null)
			.sort((a, b) => b.parsed.y - a.parsed.y);

		if (tooltip.opacity === 0 || rows.length === 0) {
			el.style.display = 'none';
			return;
		}

		let local = FH.t('Local'),
			columns = Stats.gbgTooltipColumns,
			forecast = Stats._lastGBGForecast,
			rates = Stats._lastGBGRates,
			showBehind = columns.includes('behind'),
			showAhead = columns.includes('ahead'),
			// a rate needs a snapshot behind it, one alone gives the column nothing to show
			showRate = columns.includes('rate') && !!rates,
			num = (value) => value === null || value === undefined ? '&ndash;' : Math.round(value).toLocaleString(local);

		// projected points carry no measurement of their own, they are built from the forecast's rate
		let isProjected = rows.some(p => p.raw?.forecast),
			measured = isProjected ? null : rates?.[Math.round(rows[0].parsed.x / 1000)],
			basisHours = isProjected ? forecast?.hours : measured?.hours,
			rateOf = (guildId) => isProjected ? forecast?.points[guildId]?.rate : measured?.rates[guildId];

		let head = `<th>${FH.t('General.Guild')}</th>
				<th class="text-right">${FH.t('Boxes.GuildFights.Stats.TTPoints')}</th>`;

		if (showBehind) head += `<th class="text-right">${FH.t('Boxes.GuildFights.Stats.TTBehind')}</th>`;
		if (showAhead) head += `<th class="text-right">${FH.t('Boxes.GuildFights.Stats.TTAhead')}</th>`;
		if (showRate) head += `<th class="text-right">${FH.t('Boxes.GuildFights.Stats.TTRate')}
				${basisHours ? `<span class="stats-tooltip-basis">${FH.t('Boxes.GuildFights.Stats.TTRateBasis').replace('__hours__', Math.round(basisHours))}</span>` : ''}</th>`;

		let body = rows.map((point, i) => {
			let cells = `<td><span class="stats-tooltip-swatch" style="background:${point.dataset.borderColor ?? '#ccc'};"></span> ${point.dataset.label}</td>
				<td class="text-right">${num(point.parsed.y)}</td>`;

			if (showBehind) cells += `<td class="text-right">${num(i > 0 ? rows[i - 1].parsed.y - point.parsed.y : null)}</td>`;
			if (showAhead) cells += `<td class="text-right">${num(i < rows.length - 1 ? point.parsed.y - rows[i + 1].parsed.y : null)}</td>`;
			if (showRate) cells += `<td class="text-right">${num(rateOf(point.dataset.guildId))}</td>`;

			return `<tr>${cells}</tr>`;
		}).join('');

		let projected = isProjected ? ` <em>${FH.t('Boxes.GuildFights.Stats.ForecastProjected')}</em>` : '';

		el.innerHTML = `<div class="stats-tooltip-title">${FH.DateFormat.format(rows[0].parsed.x, 'dateTimeLong')}${projected}</div>
			<table class="stats-tooltip-table">
				<tr>${head}</tr>
				${body}
			</table>`;

		let boxRect = document.getElementById('StatsGBG').getBoundingClientRect(),
			canvasRect = chart.canvas.getBoundingClientRect();

		el.style.display = 'block';

		// offset from the cursor, flipping to its other side rather than sticking to a box edge
		let left = canvasRect.left - boxRect.left + tooltip.caretX + 16,
			top = canvasRect.top - boxRect.top + tooltip.caretY + 16;

		if (left + el.offsetWidth > boxRect.width) left -= el.offsetWidth + 32;
		if (top + el.offsetHeight > boxRect.height) top -= el.offsetHeight + 32;

		el.style.left = Math.max(0, left) + 'px';
		el.style.top = Math.max(0, top) + 'px';
	},


	// optional columns of the victory points tooltip (guild and points are always shown)
	gbgTooltipColumns: (FH.Storage.getItem('StatsGBGTooltipColumns') ?? 'ahead,rate').split(','),


	// victory points forecast of the running GBG round, see getGBGForecast()
	gbgForecast: {
		enabled: FH.Storage.getItem('StatsGBGForecast') === '1',
		available: false,
		dirty: false,
		minSpan: 86400,
		minSnapshots: 3,
		rateWindow: 86400,
	},


	/**
	 * Points per hour of every guild at every snapshot, each measured back to the snapshot
	 * closest to rateWindow earlier. 
	 *
	 * @param entries guildHistory rows of the current round, oldest first
	 * @returns {Object.<number, {hours: number, rates: Object.<number, number>}>|null}
	 */
	getGBGRateSeries: (entries) => {
		if (entries.length < 2) return null;

		let window = Stats.gbgForecast.rateWindow,
			series = {};

		// the oldest snapshot has nothing behind it and stays out of the series
		for (let i = 1; i < entries.length; i++) {
			let current = entries[i],
				target = current.time - window,
				// closest to a day back, which can be a lot older when data is sparse
				reference = entries.slice(0, i).reduce((closest, e) =>
					Math.abs(e.time - target) < Math.abs(closest.time - target) ? e : closest),
				hours = (current.time - reference.time) / 3600;

			if (hours <= 0) continue;

			let rates = {};
			for (let guild of current.guilds) {
				let before = reference.guilds.find(g => g.id === guild.id);
				// totals are cumulative, a drop would only ever be bad data
				if (before !== undefined) rates[guild.id] = Math.max(0, (guild.points - before.points) / hours);
			}

			series[current.time] = { hours: hours, rates: rates };
		}

		return Object.keys(series).length ? series : null;
	},


	/**
	 * Projects every guild's victory points to the end of the running round, using the
	 * average points per hour of the last 24h.
	 *
	 * The projected points are placed according to hour when GBG starts/ends
	 *
	 * @param entries guildHistory rows of the current round, oldest first
	 * @returns {{marks: number[], hours: number, points: Object.<number, {rate: number, values: number[]}>}|null}
	 */
	getGBGForecast: (entries) => {
		let endsAt = GuildFights.CurrentGBGRound;

		if (!endsAt || entries.length < Stats.gbgForecast.minSnapshots) return null;

		let latest = entries[entries.length - 1];

		if (endsAt <= latest.time || latest.time - entries[0].time < Stats.gbgForecast.minSpan) return null;

		// the projection runs on the newest measured rate, see getGBGRateSeries()
		let measured = Stats.getGBGRateSeries(entries)?.[latest.time];

		if (!measured) return null;

		// one mark per remaining day, counted back from the end of the round so they all land on the same hour of the day.
		let marks = [];
		for (let time = endsAt; time > latest.time && marks.length < 14; time -= 86400) {
			marks.unshift(time);
		}

		let points = {};
		for (let guild of latest.guilds) {
			let rate = measured.rates[guild.id];
			if (rate === undefined) continue;

			points[guild.id] = {
				rate: rate,
				values: marks.map(time => Math.round(guild.points + rate * (time - latest.time) / 3600)),
			};
		}

		return { marks: marks, hours: measured.hours, points: points };
	},


	/**
	 * Render the player score chart for the current GBG round into #StatsGBGTabPlayers
	 */
	buildGBGPlayersChart: async () => {
		let defaultColors = ['#62a2df','#434357','#8ecf70','#db9255','#7478c7','#d35572','#d4c33e','#2b908f','#d15959','#7acfc8'];
		let roundStart = moment(GuildFights.CurrentGBGRound * 1000).subtract(11, 'days').toDate();
		// only display data from the current gbg season
		let data = await IndexDB.db.statsGBGPlayers.where('date').aboveOrEqual(roundStart).sortBy('date');

		let playerDB = await IndexDB.db.statsGBGPlayerCache.toArray();
		let players = playerDB.reduce((acc, p) => { acc[p.id] = p; return acc; }, {});

		// collect all player ids
		let playerIds = Object.keys(data.reduce((acc, row) => {
			Object.keys(row.players).forEach(p => acc[p] = true);
			return acc;
		}, {}));


		let datasets = playerIds.map((playerId, i) => {
			let playerInfo = players[playerId] || { name: '' + playerId };
			let color = defaultColors[i % defaultColors.length];
			return {
				label: playerInfo.name,
				borderColor: color,
				borderWidth: 1.5,
				backgroundColor: color,
				pointRadius: 0,
				spanGaps: true,
				data: data.map(({ date, players }) => {
					let player = players[playerId];
					let score = player ? (2 * (player.n || 0) + (player.b || 0)) : null;
					return { x: +date, y: score };
				}),
			};
		});

		let canvas = document.createElement('canvas');
		canvas.width = 1050;
		canvas.height = 450;
		$('#StatsGBGTabPlayers').empty().append(canvas)
			.append($('<div id="GBGPlayersLegend" class="chartLegend dark-bg p5" />'))
			.append($('<div id="GBGPlayersTooltip" class="chartTooltip" style="display:none;" />'))
			.append($(`<button class="btn btn-slim exportData" onclick="Stats.exportCSV(Stats._lastGBGPlayersSeries, &apos;gbg-players-${moment().format('YYYY-MM-DD')}.csv&apos;)" title="CSV">CSV</button>`));

		if (Stats.gbgPlayersChart) {
			Stats.gbgPlayersChart.destroy();
			Stats.gbgPlayersChart = null;
		}
		Stats._lastGBGPlayersSeries = datasets.map(ds => ({ name: ds.label, data: ds.data }));

		let legendPlugin = {
			id: 'htmlLegend',
			afterUpdate(chart) {
				let container = document.getElementById('GBGPlayersLegend');
				if (!container) return;

				let items = chart.options.plugins.legend.labels.generateLabels(chart);
				// sort latest player data by most points
				items.sort((a, b) => {
					let lastY = (item) => {
						let data = chart.data.datasets[item.datasetIndex]?.data;
						if (!data) return -Infinity;
						for (let i = data.length - 1; i >= 0; i--) {
							if (data[i]?.y != null) return data[i].y;
						}
						return -Infinity;
					};
					return lastY(b) - lastY(a);
				});
				let allHidden = items.length > 0 && items.every(item => item.hidden);

				container.innerHTML = Stats.renderToggleAllLegendItem(allHidden) + items.map(item => {
					let hidden = item.hidden ? 'stats-legend-hidden' : '';
					let playerInfo = players[playerIds[item.datasetIndex]] || {};
					let avatarUrl = playerInfo.avatar ? srcLinks.GetPortrait(playerInfo.avatar) : '';
					let img = avatarUrl ? `<img src="${avatarUrl}" class="stats-legend-img">` : '';
					return `<div class="stats-legend-item ${hidden} clickable" data-index="${item.datasetIndex}">
						<span class="stats-legend-swatch" style="background:${item.strokeStyle};border-color:${item.strokeStyle};"></span>
						${img}
						<span class="stats-legend-label">${item.text}</span>
					</div>`;
				}).join('');

				let toggleAllEl = container.querySelector('[data-toggleall]');
				if (toggleAllEl) {
					toggleAllEl.addEventListener('click', () => {
						let nowHidden = !allHidden;
						chart.data.datasets.forEach((_, i) => {
							chart.getDatasetMeta(i).hidden = nowHidden;
						});
						chart.update();
					});
				}

				container.querySelectorAll('.stats-legend-item[data-index]').forEach(el => {
					el.addEventListener('click', () => {
						let index = Number(el.dataset.index);
						let meta = chart.getDatasetMeta(index);
						meta.hidden = !meta.hidden;
						el.classList.toggle('stats-legend-hidden');
						chart.update();
					});
				});
			}
		};

		Stats.gbgPlayersChart = new Chart(canvas, {
			type: 'line',
			data: { datasets },
			options: {
				animation: false,
				color: '#ccc',
				scales: {
					x: {
						type: 'time',
						time: {
							unit: 'hour',
							displayFormats: { hour: 'dd, HH:mm' }
						},
						ticks: { maxRotation: 45 }
					},
					y: { beginAtZero: true }
				},
				plugins: {
					legend: {
						display: false,
					},
					tooltip: {
						enabled: false,
						mode: 'nearest',
						intersect: false,
						external: ({ chart, tooltip }) => {
							let el = document.getElementById('GBGPlayersTooltip');
							if (!el) return;

							if (tooltip.opacity === 0) {
								el.style.display = 'none';
								return;
							}

							let item = tooltip.dataPoints?.[0];
							if (!item) return;

							let dataSet = item.dataset;
							let playerInfo = players[playerIds[item.datasetIndex]] || {};
							let avatarUrl = playerInfo.avatar ? srcLinks.GetPortrait(playerInfo.avatar) : '';
							let img = avatarUrl ? `<img src="${avatarUrl}" class="stats-tooltip-img">` : '';
							let date = moment(item.parsed.x).format(FH.t('DateTime'));

							el.innerHTML = `<div class="stats-tooltip-title">
									<span class="stats-tooltip-swatch" style="background:${dataSet.borderColor};"></span>
									${img} <span>${dataSet.label}:</span>
								</div>
								<div class="stats-tooltip-value">${date}: <b>${FH.HTML.Format(item.parsed.y)}</b></div>`;

							let canvasRect = chart.canvas.getBoundingClientRect();
							let tabRect = document.getElementById('StatsGBGTabPlayers').getBoundingClientRect();
							let left = canvasRect.left - tabRect.left + tooltip.caretX + 12;
							let top  = canvasRect.top  - tabRect.top  + tooltip.caretY;
							el.style.display = 'block';
							if (left + el.offsetWidth > tabRect.width)
								left = canvasRect.left - tabRect.left + tooltip.caretX - el.offsetWidth - 12;
							el.style.left = left + 'px';
							el.style.top  = top  + 'px';
						},
					},
					zoom: {
						pan: { enabled: true, mode: 'x' },
						zoom: {
							wheel: { enabled: true },
							pinch: { enabled: true },
							mode: 'x',
						},
					},
				},
			},
			plugins: [legendPlugin]
		});
	},
};


let StockAlarm = {
	Alarms: JSON.parse(FH.Storage.getItem('StockAlarms') || '[]'),
	triggered: [],
	OptionsR: "",
	OptionsT: "",
	OptionsA: "",
	Type: null,
	Repeat: null,
			
	checkArmy: async () => {
		if (StockAlarm.Alarms == []) return;
		let alm = StockAlarm.Alarms.filter(data => data.type=="A")
		if (alm.length == 0) return
		await IndexDB.getDB();
		let x=IndexDB.db.statsUnitsH.orderBy('date').reverse().limit(2).toArray();
		await x;
		let oldX = x._value[1]?.army || {};
		let newX = x._value[0]?.army || {};
		StockAlarm.check(alm, oldX, newX);
	},

	checkResources: async () => {
		if (StockAlarm.Alarms == []) return;
		let alm = StockAlarm.Alarms.filter(data => data.type=="R")
		if (alm.length == 0) return
		await IndexDB.getDB();
		let x=IndexDB.db.statsTreasurePlayerH.orderBy('date').reverse().limit(2).toArray();
		await x;
		let oldX = x._value[1]?.resources || {};
		let newX = x._value[0]?.resources || {};
		StockAlarm.check(alm, oldX, newX);
	},

	checkTreasury: async () => {
		if (StockAlarm.Alarms == []) return;
		let alm = StockAlarm.Alarms.filter(data => data.type=="T")
		if (alm.length == 0) return
		await IndexDB.getDB();
		let x=IndexDB.db.statsTreasureClanH.orderBy('date').reverse().limit(2).toArray();
		await x;
		let oldX = x._value[1]?.resources || {};
		let newX = x._value[0]?.resources || {};
		StockAlarm.check(alm, oldX, newX);
	},

	check: (alm, oldX, newX) => {
		for (a of alm) {
			if (newX[a.id]<a.value) {
				switch (a.repeat) {
					case 0: //alarm every time
						trigger(a);
						break;
					case 1: //alarm once per session
						if (!StockAlarm.triggered.some(e => (e.id === a.id && e.type===a.type))) {
							trigger(a)
						}
						break;
					case 2: //alarm once
						if (oldX[a.id] > a.value) trigger(a);
						break;

				}
			}
		}
	},

	trigger: (alm) => {
		StockAlarm.triggered.push({type:alm.type,id:alm.id})
		FH.HTML.ShowToastMsg({
			head: FH.t('Boxes.LowStock.LowStockHeader'),
			text: replace(replace(FH.t('Boxes.LowStock.LowStockMessage'),'%name%',alm.name),'%amount%',alm.value),
			type: 'warning',
			hideAfter: 20000,
		});
	},

	showDialogue: async () => {
		StockAlarm.Type ="R";
		StockAlarm.Repeat = 1;
	
		await IndexDB.getDB();
		let xA=IndexDB.db.statsUnitsH.orderBy('date').reverse().limit(1).toArray();
		await xA;
		let A=xA._value[0]?.army || {};
		let xR=IndexDB.db.statsTreasurePlayerH.orderBy('date').reverse().limit(1).toArray();
		await xR;
		let R = xR._value[0]?.resources || {};
		let xT=IndexDB.db.statsTreasureClanH.orderBy('date').reverse().limit(1).toArray();
		await xT;
		let T = xT._value[0]?.resources || {};
		let OR = [];
		let OT = [];
		let OA = [];
		era="";
		setClass = true;
		for (x of FH.Goods.List) {
			if (era != x.era) {
				setClass = !setClass;
				era = x.era;
			}
			if (R[x.id]>0) OR.unshift(`<option value="${x.id}" data-name="${x.name}" class="${setClass ? 'LShighlight':''}">${x.name} (${R[x.id]})</option>`)
			if (T[x.id]>0) OT.unshift(`<option value="${x.id}" data-name="${x.name}" class="${setClass ? 'LShighlight':''}">${x.name} (${T[x.id]})</option>`)
		};
		era="";
		setClass = true;
		for (x of Unit.Types) {
			if (era != x.minEra) {
				setClass = !setClass;
				era = x.minEra;
			}
			if (A[x.unitTypeId]>0) OA.unshift(`<option value="${x.unitTypeId}" data-name="${x.name}" class="${setClass ? 'LShighlight':''}">${x.name} (${A[x.unitTypeId]})</option>`)
		};
		StockAlarm.OptionsR=OR.join();
		StockAlarm.OptionsA=OA.join();
		StockAlarm.OptionsT=OT.join();
		
		FH.HTML.AddCssFile('stats');
        
        FH.HTML.Box({
            id: 'LowStock',
            title: FH.t('Boxes.LowStock.Title'),
            auto_close: true,
            dragdrop: true,
            minimize: true,
			resize : true
        });

		let htmltext = `<span id="LowStockType">`;
		htmltext += `<img class="options selected" data-type="R" src="${srcLinks.get("/shared/icons/reward_icons/reward_icon_random_goods.png",true)}">`;
		htmltext += `<img class="options" data-type="T" src="${srcLinks.get("/shared/icons/reward_icons/reward_icon_treasury_goods.png",true)}">`;
		htmltext += `<img class="options" data-type="A" src="${srcLinks.get("/shared/icons/reward_icons/reward_icon_all_units.png",true)}"></span>`;
		htmltext += `<select id="LowStockID">${StockAlarm.OptionsR}</select>`;
		htmltext += `<input id="LowStockValue" "type="Number" placeholder="alert threshold">`; //Add Translation!!
		htmltext += `<span id="LowStockRepeat">`;
		htmltext += `<img class="options" data-repeat="2" src="${FH.extUrl}js/web/stats/images/once.png">`;
		htmltext += `<img class="options  selected" data-repeat="1" src="${FH.extUrl}js/web/stats/images/once_per_session.png">`;
		htmltext += `<img class="options" data-repeat="0" src="${FH.extUrl}js/web/stats/images/always.png"></span>`
		htmltext += `<span id="LowStockAddBtn" class="btn btn-green" onclick="StockAlarm.addbtn">+</span>`;
		htmltext += `<table class="foe-table" id="LowStockAlarmsList">`;
		htmltext += `<tr><th>type</th><th>name</th><th>threshold</th><th>repeat</th><th></th></tr>` //Add Translation!!
		htmltext += `</table>`;
		
		
		$('#LowStockBody').html(htmltext);

		for (let x of StockAlarm.Alarms) {
			StockAlarm.addline(x.type, x.id, x.name, x.value, x.repeat);
		}

		$('#LowStockType .options').on("click", (e) => {
			$('#LowStockType .options').removeClass("selected");
			e.target.classList.add("selected");
			StockAlarm.Type = e.target.dataset.type;
			$('#LowStockID').html(StockAlarm["Options" + StockAlarm.Type]);
		});
		$('#LowStockRepeat .options').on("click", (e) => {
			$('#LowStockRepeat .options').removeClass("selected");
			e.target.classList.add("selected");
			StockAlarm.Repeat = Number(e.target.dataset.repeat);
		});
		$('#LowStockAddBtn').on("click", (e) => {
			let IDel = document.getElementById("LowStockID");
			let id = IDel.value;
			let name = IDel.options[IDel.selectedIndex].dataset.name;
			let value = Number(document.getElementById("LowStockValue").value);
			StockAlarm.add(StockAlarm.Type,id, name,value,StockAlarm.Repeat);
			StockAlarm.addline(StockAlarm.Type,id, name,value,StockAlarm.Repeat);
		});
	},

	rembtn:(e) =>{
		let line= e.target.parentElement.parentElement;
		let type= e.target.dataset.type;
		let id= e.target.dataset.id;
		let name= e.target.dataset.name;
		let value= Number(e.target.dataset.value);
		let repeat= Number(e.target.dataset.repeat);
		StockAlarm.remove(type,id, name,value,repeat)
		line.remove()
	},
	
	add: (type, id, name, value, repeat) => {
		StockAlarm.Alarms.push({
			type: type,
			id: id,
			name: name,
			value: value,
			repeat: repeat
		})
		FH.Storage.setItem("StockAlarms",JSON.stringify(StockAlarm.Alarms));
	},

	addline: (type, id, name, value, repeat)=>{
		let table = document.getElementById('LowStockAlarmsList');
		let row = table.insertRow(1);
		let typeImg = '';
		switch (type) {
			case "R": 
				typeImg = srcLinks.get("/shared/icons/reward_icons/reward_icon_random_goods.png",true);
				break;
			case "T":
				typeImg = srcLinks.get("/shared/icons/reward_icons/reward_icon_treasury_goods.png",true);
				break;
			case "A":
				typeImg = srcLinks.get("/shared/icons/reward_icons/reward_icon_all_units.png",true);
				break;
		}
		let repeatImg = '';
		switch (repeat) {
			case 0: 
				repeatImg = FH.extUrl + "js/web/stats/images/always.png";
				break;
			case 1:
				repeatImg = FH.extUrl + "js/web/stats/images/once_per_session.png";
				break;
			case 2:
				repeatImg = FH.extUrl + "js/web/stats/images/once.png";
				break;
		}
		html = `<td><img src="${typeImg}"></td>`;
		html += `<td>${name}</td>`;
		html += `<td>${value}</td>`;
		html += `<td><img src="${repeatImg}"></td>`;
		html += `<td><span class="btn btn-delete LowStockRemBtn" data-id="${id}" data-name="${name}" data-value="${value}" data-repeat="${repeat}" data-type="${type}" onclick="StockAlarm.rembtn(event)">-</span></td>`;
		
		row.innerHTML = html;
		
	},

	remove: (type, id, name, value, repeat) => {
		let i = StockAlarm.Alarms.findIndex( x => x.type==type && x.id==id && x.name == name && x.repeat == repeat && x.value == value);
		if (i>-1) {
			StockAlarm.Alarms.splice(i,1);
			FH.Storage.setItem("StockAlarms",JSON.stringify(StockAlarm.Alarms));
			$(`#LowStockType [data-type="${type}"]`).trigger("click");
			$(`#LowStockRepeat [data-repeat="${repeat}"]`).trigger("click");
			$(`#LowStockValue`).val(value);
			$(`#LowStockValue option[value="${id}"]`).prop('selected', true)
		}
	}

}