/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
*/

FH.proxy.addHandler('ClanService', 'getOwnClanData', (data, postData) => {
	let requestMethod = postData[0]['requestMethod'];
	if (requestMethod === 'getOwnClanData') {
		GuildMemberStat.Data = data.responseData;

		if (GuildMemberStat.Data !== undefined && !GuildMemberStat.hasUpdateProgress) {
			GuildMemberStat.UpdateData('clandata', null).then((e) => {

				if ($('#guildMemberstat-Btn').hasClass('hud-btn-red')) {
					$('#guildMemberstat-Btn').removeClass('hud-btn-red');
					$('#guildMemberstat-Btn-closed').remove();
				}

			});
		}
	}
});

// Treasury Goods 
FH.proxy.addHandler('ClanService', 'getTreasury', (data, postData) => {
	let requestMethod = postData[0]['requestMethod'];
	if (requestMethod === 'getTreasury') {
		let Goods = data.responseData.resources;

		if (Goods !== undefined)
		{
			GuildMemberStat.setEraGoods(Goods);
		}
	}
});
FH.proxy.addHandler('ClanService', 'getTreasuryBag', (data, postData) => {
	if (data.responseData?.type?.value && data.responseData?.type?.value !== 'ClanMain') return; // for now ignore all other source types
	let requestMethod = postData[0]['requestMethod'];
	if (requestMethod === 'getTreasuryBag') {
		let Goods = data.responseData.resources.resources;

		if (Goods !== undefined)
			GuildMemberStat.setEraGoods(Goods);
	}
});


// Forum Activity 
FH.proxy.addHandler('ConversationService', 'getConversation', (data, postData) => {
	let ConversationData = data.responseData;

	if (ConversationData !== undefined) {
		// Check for guild message type (1 is personal message)
		if (ConversationData.type !== undefined && (ConversationData.type === 3 || ConversationData.type === 7)) {
			if (ConversationData.id !== undefined) {
				GuildMemberStat.ConversationIds.push(ConversationData.id);
				GuildMemberStat.UpdateData('forum', ConversationData);
			}
		}
	}
});

FH.proxy.addHandler('ConversationService', 'getMessages', (data, postData) => {
	let ConversationData = data.responseData;

	if (ConversationData !== undefined) {
		GuildMemberStat.UpdateData('forum', {
			messages: ConversationData
		});
	}
});

// GEX member statistic
FH.proxy.addHandler('GuildExpeditionService', 'getContributionList', (data, postData) => {
	GuildMemberStat.GexData = data.responseData;
	if (GuildMemberStat.GexData !== undefined)
		GuildMemberStat.UpdateData('gex', null);
});

FH.proxy.addHandler('GuildExpeditionService', 'getOverview', (data, postData) => {
	let Data = data.responseData;
	if (Data !== undefined) {
		if (data.responseData['state'] !== 'inactive')
			GuildMemberStat.GEXId = Data.nextStateTime;
		else
			GuildMemberStat.GEXId = (Data.nextStateTime * 1 - 86400);
	}
});

// Guild Goods Buildings
FH.proxy.addHandler('OtherPlayerService', 'visitPlayer', (data, postData) => {
	let GuildMember = data.responseData.other_player;
	let IsGuildMember = GuildMember.is_guild_member;

	if (IsGuildMember) {
		let member = {
			player_id: GuildMember.player_id,
			era: GuildMember.era
		}

		GuildMemberStat.ReadGuildMemberBuildings(data.responseData, member);
	}
});

// GuildBattleGround member statistic
FH.proxy.addHandler('GuildBattlegroundService', 'getPlayerLeaderboard', (data, postData) => {
	GuildMemberStat.GBGData = data.responseData;
	if (GuildMemberStat.GBGData !== undefined)
		GuildMemberStat.UpdateData('gbg', null);
});

FH.proxy.addHandler('GuildBattlegroundService', 'getBattleground', (data, postData) => {
	let Data = data.responseData;
	if (Data !== undefined)
		GuildMemberStat.GBGId = Data.endsAt;
});

FH.proxy.addHandler('GuildBattlegroundStateService', 'getState', (data, postData) => {
	if (data.responseData['stateId'] !== 'participating') {
		let Data = data.responseData;
		if (Data !== undefined) {
			GuildMemberStat.GBGId = parseInt(Data.startsAt) - 259200;
			GuildMemberStat.UpdateData('gbg', data.responseData['playerLeaderboardEntries']);
		}
	}
});


let GuildMemberStat = {
	db: null,
	Data: undefined,
	EraGroup: undefined,
	GexData: undefined,
	GBGData: undefined,
	GBGId: undefined,
	GEXId: undefined,
	TreasuryGoodsData: {},
	ConversationIds: [],
	CurrentStatGroup: 'Member',
	hasGuildMemberRights: false,
	acceptedDeleteWarning: false,
	hasUpdateProgress: false,
	Settings: {
		autoStartOnUpdate: 1,
		showDeletedMembers: 1,
		showSearchbar: 1,
		showBattlesWon: 0,
		gexgbgDateFormat: 'week',
		showZeroValues: 0,
		hideMessages: 1,
		resultMode: 'last',
		lastupdate: 0
	},
	MemberDict: {},
	ExportData: undefined,

	GuildPermission_Founder: 1,
	GuildPermission_Leader: 2,
	GuildPermission_Inviter: 4,
	GuildPermission_Moderator: 8,
	GuildPermission_Trusted: 16,
	GuildPermission_GBGOfficer: 64,


	/**
	 * @returns {Promise<void>}
	 */
	checkForDB: async (playerID) => {
		const DBName = `ForgeHammerDB_GuildMemberStat_${playerID}`;

		GuildMemberStat.db = new Dexie(DBName);

		GuildMemberStat.db.version(1).stores({
			player: '++id, player_id, score, deleted',
			gex: '++id, player_id, gexweek, &[player_id+gexweek], solvedEncounters',
			gbg: '++id, player_id, gbgid, &[player_id+gbgid], battlesWon, negotiationsWon, rank',
			activity: 'player_id',
			warning: 'player_id',
			forum: 'player_id'
		});

		GuildMemberStat.db.version(2).stores({
			player: '++id, player_id, score, deleted',
			gex: '++id, player_id, gexweek, &[player_id+gexweek], solvedEncounters, trial',
			gbg: '++id, player_id, gbgid, &[player_id+gbgid], battlesWon, negotiationsWon, rank',
			activity: 'player_id',
			warning: 'player_id',
			forum: 'player_id'
		});

		LegacyDB.attach(GuildMemberStat.db);

		GuildMemberStat.db.open();
	},


	BuildBox: (event) => {
		if ($('#GuildMemberStat').length === 0) {
			FH.HTML.Box({
				id: 'GuildMemberStat',
				title: FH.t('Boxes.GuildMemberStat.Title'),
				auto_close: true,
				dragdrop: true,
				resize: true,
				minimize: true,
				settings: GuildMemberStat.GuildMemberStatSettings,
				popout: true
			});

			FH.helper.preloader.show('#GuildMemberStat');

			FH.HTML.AddCssFile('guildmemberstat');
		}
		else if (!event) {
			FH.HTML.CloseOpenBox('GuildMemberStat');
			return;
		}

		GuildMemberStat.InitSettings();

		$('#GuildMemberStat').on('click', '.toggle-statistic', function () {
			GuildMemberStat.CurrentStatGroup = $(this).data('value');

			$("#gmsTabs").find("li").removeClass("active");
			$(this).parent().addClass("active");
			$('#gms-filter-input').val('').removeClass('highlight').hide();

			switch (GuildMemberStat.CurrentStatGroup) {
				case 'Member':
					GuildMemberStat.Show();
					break;
				case 'GuildBuildings':
					GuildMemberStat.ShowGuildBuildings();
					break;
				case 'Eras':
					GuildMemberStat.ShowGuildEras();
					break;
				case 'GuildGoods':
					GuildMemberStat.ShowGuildGoods();
					break;
				case 'GreatBuildings':
					GuildMemberStat.ShowGreatBuildings();
					break;
			}

		});

		GuildMemberStat.CurrentStatGroup = 'Member';
		GuildMemberStat.Show();
	},


	ReadGuildMemberBuildings: async (Buildings, Member) => {
		let entity = Buildings['city_map']['entities'];
		let GuildGoodsBuildings = [];
		let GuildPowerBuildings = [];
		let GBTempID = 0;
		let LgBuildings = [];

		for (let i in entity) {
			GBTempID++;

			if (entity.hasOwnProperty(i)) {
				let EntityID = entity[i]['cityentity_id'];
				let CityEntity = FH.Main.CityEntities[EntityID];
				let EntityEraId = entity[i].level !== undefined ? (entity[i].level + 1) : null;
				let EntityEra = EntityEraId !== null ? Technologies.EraNames[EntityEraId] : null;
				let isGreatBuilding = entity[i]['type'] === 'greatbuilding';

				if (isGreatBuilding) {
					let lgd = {
						cityentity_id: entity[i]['cityentity_id'],
						name: CityEntity['name'],
						level: entity[i]['level'],
						max_level: entity[i]['max_level'],
						invested_forge_points: entity[i]['state']['invested_forge_points'],
						forge_points_for_level_up: entity[i]['state']['forge_points_for_level_up']
					};

					LgBuildings.push(lgd);
				}

				// Check for clan power building (Ruhmeshalle etc.)
				if (CityEntity['type'] && CityEntity['type'] === 'clan_power_production') {
					let EntityLevel = EntityEra ? EntityEra : Member.era;
					let value = CityEntity['entity_levels'].find(data => data.era === EntityLevel);
					let clan_power = typeof value.clan_power !== 'undefined' ? value.clan_power : 0;

					GuildPowerBuildings.push({ gbid: GBTempID, entity_id: EntityID, name: CityEntity['name'], power: { value: clan_power, motivateable: null }, level: EntityEraId, era: Member.era });
				}

				if (CityEntity['abilities']) {
					for (let AbilityIndex in CityEntity['abilities']) {

						if (!CityEntity['abilities'].hasOwnProperty(AbilityIndex) || CityEntity['abilities'][AbilityIndex]['__class__'] === undefined || CityEntity['abilities'][AbilityIndex]['__class__'] !== 'AddResourcesToGuildTreasuryAbility')
							continue;

						let Ability = CityEntity['abilities'][AbilityIndex];
						let Resources = 0;
						let goods = null;

						if (Ability['additionalResources'] && Ability['additionalResources']['AllAge'] && Ability['additionalResources']['AllAge']['resources'])
							Resources = Object.values(Ability['additionalResources']['AllAge']['resources'])[0];

						// Check for clan power building (Ehrenstatue etc.)
						if (EntityEra !== null && Ability['additionalResources'][EntityEra] !== undefined && Ability['additionalResources'][EntityEra]['resources'] !== undefined && Ability['additionalResources'][EntityEra]['resources']['clan_power'] !== undefined) {
							let clan_power = Ability['additionalResources'][EntityEra]['resources']['clan_power'];
							GuildPowerBuildings.push({ gbid: GBTempID, entity_id: EntityID, name: CityEntity['name'], power: { value: clan_power, motivateable: null }, level: EntityEraId, era: EntityEra });
						}

						let goodSum = Resources;

						if (EntityEra !== null) {
							goods = Object.values(FH.Goods.Data).filter(function (Good) {
								return Good.era === EntityEra && Good.abilities.goodsProduceable !== undefined;
							}).map(function (row) {
								return { good_id: row.id, value: goodSum / 5 };
							}).sort(function (a, b) { return a.good_id.localeCompare(b.good_id) });
						}

						GuildGoodsBuildings.push({ gbid: GBTempID, entity_id: EntityID, name: CityEntity['name'], resources: { totalgoods: goodSum, goods: goods }, level: EntityEraId, era: EntityEra, isGreatBuilding: isGreatBuilding });
					}
				}

				// get buildings with new JSON format
				// TODO Must be enhanced when new buildings are in place and its structure is known.
				if (EntityEra && CityEntity['components'] && CityEntity['components'][EntityEra] && CityEntity['components'][EntityEra]['production'] && CityEntity['components'][EntityEra]['production']['options']) {

					let opt = CityEntity['components'][EntityEra]['production']['options'];
					let goods = null;
					let goodSum = 0;

					for (let o in opt) {
						if (!opt.hasOwnProperty(o) || opt[o]['products'] === undefined) { continue; }

						let products = opt[o]['products'];

						for (let p in products) {
							if (!products.hasOwnProperty(p) || products[p]['guildResources'] === undefined || products[p]['guildResources']['resources'] === undefined) { continue; }

							let onlywhenmotivated = products[p].onlyWhenMotivated && products[p].onlyWhenMotivated === true ? true : false;

							if (products[p]['guildResources']['resources']['all_goods_of_age'])
							{
								goodSum += products[p]['guildResources']['resources']['all_goods_of_age'];

								goods = Object.values(FH.Goods.Data).filter(function (Good) {
									return Good.era === EntityEra && Good.abilities.goodsProduceable !== undefined;
								}).map(function (row) {
									return { good_id: row.id, value: products[p]['guildResources']['resources']['all_goods_of_age'] / 5 };
								}).sort(function (a, b) { return a.good_id.localeCompare(b.good_id) });
							}

							GuildGoodsBuildings.push({ gbid: GBTempID, entity_id: EntityID, name: CityEntity['name'], resources: { totalgoods: goodSum, goods: goods, onlywhenmotivated: onlywhenmotivated }, level: EntityEraId, era: EntityEra, isGreatBuilding: isGreatBuilding });
						}
					}
				} else if (EntityEra && CityEntity?.components?.AllAge?.production?.options) {
					let opt = CityEntity.components.AllAge.production.options;
					let goods = null;
					let goodSum = 0;

					for (let o in opt) {
						if (!opt.hasOwnProperty(o) || opt[o]['products'] === undefined) { continue; }

						let products = opt[o]['products'];

						for (let p in products) {
							if (!products.hasOwnProperty(p) || products[p]['guildResources'] === undefined || products[p]['guildResources']['resources'] === undefined) { continue; }

							let onlywhenmotivated = products[p].onlyWhenMotivated && products[p].onlyWhenMotivated === true ? true : false;

							if (products[p]['guildResources']['resources']['all_goods_of_age']) {
								goodSum += products[p]['guildResources']['resources']['all_goods_of_age'];

								goods = Object.values(FH.Goods.Data).filter(function (Good) {
									return Good.era === EntityEra && Good.abilities.goodsProduceable !== undefined;
								}).map(function (row) {
									return { good_id: row.id, value: products[p]['guildResources']['resources']['all_goods_of_age'] / 5 };
								}).sort(function (a, b) { return a.good_id.localeCompare(b.good_id) });
							}

							GuildGoodsBuildings.push({ gbid: GBTempID, entity_id: EntityID, name: CityEntity['name'], resources: { totalgoods: goodSum, goods: goods, onlywhenmotivated: onlywhenmotivated }, level: EntityEraId, era: EntityEra, isGreatBuilding: isGreatBuilding });
						}
					}
				}

				if (entity[i].state && entity[i]['state']['current_product']) {
					let currentProducts = entity[i]['state']['current_product']['products'] || [entity[i]['state']['current_product']];
					let clanGoods = currentProducts.filter(product => (product['name'] === 'clan_goods' || product['name'] === 'clan_goods_extended') && product['goods']);
					if (!clanGoods.length)
						continue;

					let goodsById = {};
					for (let product of clanGoods) {
						for (let good of product['goods']) {
							goodsById[good.good_id] = (goodsById[good.good_id] || 0) + good.value;
						}
					}
					let goods = Object.entries(goodsById).map(([good_id, value]) => ({ good_id: good_id, value: value })).sort(function (a, b) { return a.good_id.localeCompare(b.good_id) });
					let totalgoods = goods.reduce((sum, good) => sum + good.value, 0);

					GuildGoodsBuildings.push({ gbid: GBTempID, entity_id: EntityID, name: CityEntity['name'], resources: { totalgoods: totalgoods, goods: goods }, level: entity[i]['level'], era: Member.era, isGreatBuilding: isGreatBuilding });
				}
			}
		}

		let memberBoosts = GuildMemberStat.GetMemberBoosts(Member);
		let contribution = memberBoosts ? {
			copper: memberBoosts.contribution_boost || 0,
			gold: memberBoosts.contribution_boost_gold || 0,
			own: Member.player_id === FH.Player.ID
		} : null;

		// apply guild goods boosts
		let guildGoodsBoost = memberBoosts?.guild_goods_production || 0;
		if (guildGoodsBoost > 0) {
			for (let building of GuildGoodsBuildings) {
				if (building.isGreatBuilding || !building.resources) continue;

				let resources = building.resources;
				if (resources.goods) {
					resources.goods = resources.goods.map(good => ({ ...good, value: good.value + Math.round(good.value * guildGoodsBoost / 100) }));
					resources.totalgoods = resources.goods.reduce((sum, good) => sum + good.value, 0);
				}
				else {
					resources.totalgoods += Math.round(resources.totalgoods * guildGoodsBoost / 100);
				}
			}
		}

		let PlayerGuildBuildings = { player_id: Member.player_id, era: Member.era, guildbuildings: GuildPowerBuildings.concat(GuildGoodsBuildings), greatbuildings: LgBuildings, guildGoodsBoost: guildGoodsBoost, contribution: contribution };

		await GuildMemberStat.UpdateData('guildbuildings', PlayerGuildBuildings);
	},


	GetMemberBoosts: (Member) => {
		try {
			if (Member.player_id === FH.Player.ID) 
				return Boosts.Sums;

			if (FH.ActiveMap !== 'OtherPlayer' || FH.LastMapPlayerID !== Member.player_id || !Object.keys(CityMap.OtherPlayer.mapData || {}).length)
				return null;

			CityMap.OtherPlayer.eraName = CityMap.OtherPlayer.eraName || Member.era;
			let buildings = Object.values(CityBuildings.createBuildings(Object.values(CityMap.OtherPlayer.mapData)));
			return Profile.getOtherPlayerValues(buildings);
		}
		catch (e) {
			console.error('GuildMemberStat: member boosts could not be calculated', e);
			return null;
		}
	},


	UpdateData: async (source, data) => {
		GuildMemberStat.InitSettings();
		GuildMemberStat.MemberDict = {};

		GuildMemberStat.hasGuildMemberRights = (FH.Guild.Permission & GuildMemberStat.GuildPermission_Leader) > 0 || (FH.Guild.Permission & GuildMemberStat.GuildPermission_Founder) > 0;

		switch (source) {
			case 'clandata':

				let currentClanId = GuildMemberStat.Data.id !== undefined ? GuildMemberStat.Data.id : undefined;
				let memberdata = GuildMemberStat.Data.members;

				if (typeof memberdata === 'undefined' || currentClanId === undefined) return;

				let ActiveMembers = [];
				let localClanId = JSON.parse(FH.Storage.getItem('GuildMemberStatClanId'));

				if (!localClanId)
					localClanId = currentClanId;

				GuildMemberStat.hasUpdateProgress = true;

				for (let i in memberdata) {
					if (memberdata.hasOwnProperty(i)) {
						memberdata[i]['activity'] = GuildMemberStat.hasGuildMemberRights ? memberdata[i]['activity'] : null;
						memberdata[i]['won_battles'] = memberdata[i]['won_battles'] ? memberdata[i]['won_battles'] : 0;
						memberdata[i]['rank'] = (i * 1 + 1);

						ActiveMembers.push(memberdata[i].player_id);

						// activity is not present when member is offline since 8 days
						if (typeof memberdata[i].activity === 'undefined')
							memberdata[i].activity = 0;

						await GuildMemberStat.RefreshGuildMemberDB(memberdata[i]);

						if (GuildMemberStat.hasGuildMemberRights && memberdata[i].activity < 2) {
							let Warning = {
								player_id: memberdata[i].player_id,
								lastwarn: FH.Main.getCurrentDate(),
								lastactivity: memberdata[i]['activity'],
								warnings: [{
									activity: memberdata[i].activity,
									date: FH.Main.getCurrentDate()
								}]
							}

							await GuildMemberStat.SetActivityWarning(Warning, false);
						}
					}
				}

				// Update Own Guild support buildings
				if (FH.Main.CityMapData && Object.keys(FH.Main.CityMapData).length > 0) {
					let self = {
						player_id: FH.Player.ID,
						era: FH.CurrentEra
					}
					await GuildMemberStat.ReadGuildMemberBuildings({ city_map: { entities: Object.values(FH.Main.CityMapData) } }, self);
				}

				// Insert update time & current GuildId
				GuildMemberStat.Settings.lastupdate = FH.Main.getCurrentDate();
				FH.Storage.setItem('GuildMemberStatSettings', JSON.stringify(GuildMemberStat.Settings));
				FH.Storage.setItem('GuildMemberStatClanId', currentClanId);

				// Array with all valid player_id is send to mark all player_id which ar not in this array as deleted
				await GuildMemberStat.MarkMemberAsDeleted(ActiveMembers);

				// ex members are deleted after 14 days, instantly after a guild change
				await GuildMemberStat.DeleteExMembersOlderThan(localClanId !== currentClanId ? -1 : 14);

				if (GuildMemberStat.hasGuildMemberRights && GuildMemberStat.Settings.autoStartOnUpdate) {
					GuildMemberStat.CurrentStatGroup = 'Member';
					GuildMemberStat.BuildBox(true);
				}
				break;

			case 'gex':
				let gexid = GuildMemberStat.GEXId;
				let gexdata = GuildMemberStat.GexData;

				if (typeof gexdata == 'undefined') return;

				for (let i in gexdata) {
					if (gexdata.hasOwnProperty(i)) {
						let rank = (i * 1 + 1);
						let gexDB = {
							gexweek: gexid,
							rank: rank,
							data: gexdata[i]
						}
						await GuildMemberStat.RefreshPlayerGexDB(gexDB);
					}
				}

				if ($('#GuildMemberStatBody').length) {
					await GuildMemberStat.Show();
				}
				break;

			case 'gbg':

				let gbgid = GuildMemberStat.GBGId;
				let gbgdata = (data !== null) ? data : GuildMemberStat.GBGData;

				if (gbgdata === undefined) return;

				for (let i in gbgdata) {
					if (gbgdata.hasOwnProperty(i)) {
						let gbgDB = {
							gbgid: gbgid,
							data: gbgdata[i]
						}
						await GuildMemberStat.RefreshPlayerGBGDB(gbgDB);
					}
				}

				if ($('#GuildMemberStatBody').length)
				{
					GuildMemberStat.CurrentStatGroup = 'Member';
					await GuildMemberStat.Show();
				}

				break;

			case 'forum':

				let messagedata = data.messages;
				let messages = [];

				if (typeof messagedata == 'undefined') return;

				for (let i in messagedata) {
					if (messagedata.hasOwnProperty(i)) {
						if (typeof messagedata[i].conversationId === 'undefined' && !GuildMemberStat.ConversationIds.includes(messagedata[i].conversationId))
							continue;

						if (typeof messagedata[i].sender != 'undefined' && typeof messagedata[i].sender.player_id != 'undefined') {
							let m = {
								player_id: messagedata[i].sender.player_id,
								message_id: messagedata[i].id
							}
							messages.push(m);
						}
					}
				}

				await GuildMemberStat.RefreshForumDB(messages);

				break;

			case 'guildbuildings':

				if (data === undefined || data.length <= 0) {
					return;
				}

				if (data['player_id'] !== undefined && data['guildbuildings'] !== undefined && data['greatbuildings'] !== undefined) {
					await GuildMemberStat.RefreshPlayerGuildBuildingsDB(data);
				}

				break;
		}
	},


	SetActivityWarning: async (Warning, force) => {
		let playerID = Warning.player_id;

		let CurrentMember = await GuildMemberStat.db.activity
			.where({
				player_id: playerID
			})
			.first();

		if (CurrentMember === undefined) {
			await GuildMemberStat.db.activity.put(Warning);
		}
		else {
			if (CurrentMember.lastactivity === undefined)
				CurrentMember.lastactivity = 1;

			if ((moment(FH.Main.getCurrentDate()).format('DD.MM.YYYY') !== moment(CurrentMember.lastwarn).format('DD.MM.YYYY')) || CurrentMember.lastactivity !== Warning.lastactivity) {

				await GuildMemberStat.db.activity.where('player_id').equals(playerID).modify(x => x.warnings.push(Warning.warnings[0]));

				await GuildMemberStat.db.activity.update(CurrentMember.player_id, {
					lastwarn: Warning.lastwarn,
					lastactivity: Warning.lastactivity
				});

			}
		}
	},


	RefreshPlayerGuildBuildingsDB: async (data) => {
		let p_id = data.player_id,
			buildings = data.guildbuildings,
			gbs = data.greatbuildings,
			era = data.era,
			boost = data.guildGoodsBoost || 0;

		let CurrentMember = await GuildMemberStat.db.player
			.where({
				player_id: p_id
			})
			.first();

		if (CurrentMember !== undefined) {
			let changes = {
				guildbuildings: { era: era, date: FH.Main.getCurrentDate(), boost: boost, buildings: buildings },
				greatbuildings: gbs
			};

			if (data.contribution)
				changes.contribution = { ...data.contribution, era: era, date: FH.Main.getCurrentDate() };

			await GuildMemberStat.db.player.update(CurrentMember.id, changes);

			if ($("#GuildMemberStat").length) {
				GuildMemberStat.CurrentStatGroup = 'Member';
				await GuildMemberStat.Show();
			}
		}
	},


	RefreshForumDB: async (Messages) => {
		for (let i in Messages) {
			if (!Messages.hasOwnProperty(i))
				break;

			let player_id = Messages[i].player_id;
			let message_id = Messages[i].message_id;
			let CurrentData = await GuildMemberStat.db.forum
				.where({
					player_id: player_id
				})
				.first();

			if (!CurrentData) {
				let m = [];
				m.push(message_id);
				await GuildMemberStat.db.forum.add({
					player_id: player_id,
					message_id: m,
					lastupdate: FH.Main.getCurrentDate()
				});
			}
			else {
				let message_ids = CurrentData.message_id;
				message_ids.push(message_id);

				await GuildMemberStat.db.forum.put({
					player_id: player_id,
					message_id: GuildMemberStat.uniq_array(message_ids),
					lastupdate: FH.Main.getCurrentDate()
				});
			}
		}
	},


	RefreshPlayerGBGDB: async (Member) => {
		let GBGPlayer = Member.data;
		let gbgid = Member.gbgid;
		let rank = (typeof GBGPlayer.rank != 'undefined' ? GBGPlayer.rank : 0);
		let battlesWon = (typeof GBGPlayer['battlesWon'] != 'undefined' ? GBGPlayer['battlesWon'] : 0);
		let negotiationsWon = (typeof GBGPlayer['negotiationsWon'] != 'undefined' ? GBGPlayer['negotiationsWon'] : 0);

		let CurrentGBGData = await GuildMemberStat.db.gbg
			.where({
				player_id: GBGPlayer.player.player_id,
				gbgid: gbgid
			})
			.first();

		if (CurrentGBGData === undefined) {
			await GuildMemberStat.db.gbg.add({
				player_id: GBGPlayer.player.player_id,
				gbgid: gbgid,
				battlesWon: battlesWon,
				negotiationsWon: negotiationsWon,
				rank: rank
			});
		}
		else {
			await GuildMemberStat.db.gbg.update(CurrentGBGData.id, {
				battlesWon: battlesWon,
				negotiationsWon: negotiationsWon,
				rank: rank
			});
		}
	},


	RefreshPlayerGexDB: async (Member) => {
		let GexPlayer = Member.data;
		let gexweek = Member.gexweek;
		let rank = Member.rank;

		let solvedEncounters = (typeof GexPlayer['solvedEncounters'] != 'undefined' ? GexPlayer['solvedEncounters'] : 0);
		let expeditionPoints = (typeof GexPlayer['expeditionPoints'] != 'undefined' ? GexPlayer['expeditionPoints'] : 0);

		let CurrentGexData = await GuildMemberStat.db.gex
			.where({
				player_id: GexPlayer.player.player_id,
				gexweek: gexweek
			})
			.first();

		if (CurrentGexData === undefined) {
			await GuildMemberStat.db.gex.add({
				player_id: GexPlayer.player.player_id,
				gexweek: gexweek,
				solvedEncounters: solvedEncounters,
				expeditionPoints: expeditionPoints,
				rank: rank,
				trial: GexPlayer.currentTrial
			});
		}
		else {
			await GuildMemberStat.db.gex.update(CurrentGexData.id, {
				solvedEncounters: solvedEncounters,
				expeditionPoints: expeditionPoints,
				rank: rank,
				trial: GexPlayer.currentTrial
			});
		}
	},


	RefreshGuildMemberDB: async (Member) => {
		let CurrentMember = await GuildMemberStat.db.player
			.where({
				player_id: Member['player_id']
			})
			.first();

		if (CurrentMember === undefined) {
			await GuildMemberStat.db.player.add({
				player_id: Member['player_id'],
				name: Member['name'],
				era: Member['era'],
				avatar: Member['avatar'],
				score: Member['score'],
				prev_score: Member['score'],
				rank: [Member['rank'], Member['rank']],
				is_online: Member['is_online'],
				is_active: Member['is_active'],
				city_name: Member['city_name'],
				activity: Member['activity'],
				won_battles: Member['won_battles'],
				date: FH.Main.getCurrentDate(),
				deleted: 0,
				updated: FH.Main.getCurrentDate()
			});
		}
		else {
			let prevRank = typeof CurrentMember.rank !== 'undefined' ? CurrentMember.rank[1] : Member['rank'];

			await GuildMemberStat.db.player.update(CurrentMember.id, {
				name: Member['name'],
				era: Member['era'],
				avatar: Member['avatar'],
				score: Member['score'],
				prev_score: CurrentMember.score,
				prev_battles: CurrentMember.won_battles,
				rank: [prevRank, Member['rank']],
				is_online: Member['is_online'],
				is_active: Member['is_active'],
				city_name: Member['city_name'],
				activity: Member['activity'],
				won_battles: Member['won_battles'],
				deleted: 0,
				updated: FH.Main.getCurrentDate()
			});
		}
	},


	MarkMemberAsDeleted: async (arr) => {
		let unknownMembers = await GuildMemberStat.db.player.where('player_id').noneOf(arr).toArray();

		if (unknownMembers === undefined || unknownMembers.length < 1)
			return;

		let newDeleted = unknownMembers.filter(function (member) {
			return member.deleted === 0;
		});

		if (newDeleted.length > 0) {
			for (let i in newDeleted) {
				await GuildMemberStat.db.player.update(newDeleted[i].id, {
					deleted: FH.Main.getCurrentDate()
				});
			}
		}
	},


	DeleteExMembersOlderThan: async (days) => {
		let currentExMembers = await GuildMemberStat.db.player.where('deleted').notEqual(0).toArray();

		if (currentExMembers === undefined || currentExMembers.length <= 0)
			return;

		for (const member of currentExMembers) {

			let time = +moment(member.deleted);

			if (Math.floor((+FH.Main.getCurrentDate() - time) / 86400000) > days) {
				let db = GuildMemberStat.db;

				await db.transaction("rw", db.player, db.gex, db.gbg, db.activity, db.warning, db.forum, async () => {

					await GuildMemberStat.db.player.where('id').equals(member.id).delete();
					await GuildMemberStat.db.gex.where('player_id').equals(member.player_id).delete();
					await GuildMemberStat.db.gbg.where('player_id').equals(member.player_id).delete();
					await GuildMemberStat.db.activity.where('player_id').equals(member.player_id).delete();
					await GuildMemberStat.db.warning.where('player_id').equals(member.player_id).delete();
					await GuildMemberStat.db.forum.where('player_id').equals(member.player_id).delete();

				});
			}
		}
	},


	ResetMessageCounter: async () => {
		await GuildMemberStat.db.forum.clear();
	},


	/**
	 * Determines the round id (= end timestamp) of the last *finished* round for GEX, GBG and QI
	 * A round counts as finished as soon as its end timestamp lies in the past
	 *
	 * @returns {Promise<{gex: (number|null), gbg: (number|null), qi: (number|null)}>}
	 */
	GetLastFinishedRounds: async () => {
		let now = FH.Main.round(+FH.Main.getCurrentDate() / 1000);
		let rounds = { gex: null, gbg: null, qi: null };

		// highest key which already lies in the past
		let lastFinished = (keys) => {
			let last = null;

			for (let key of (keys || [])) {
				let value = parseInt(key, 10);

				if (isNaN(value) || value >= now) continue;
				if (last === null || value > parseInt(last, 10)) last = key;
			}

			return last;
		};

		try {
			rounds.gex = lastFinished(await GuildMemberStat.db.gex.orderBy('gexweek').keys());
		} catch (e) { rounds.gex = null; }

		try {
			rounds.gbg = lastFinished(await GuildMemberStat.db.gbg.orderBy('gbgid').keys());
		} catch (e) { rounds.gbg = null; }

		try {
			if (typeof QiProgress !== 'undefined' && QiProgress.db)
				rounds.qi = lastFinished(await QiProgress.db.history.toCollection().primaryKeys());
		} catch (e) { rounds.qi = null; }

		return rounds;
	},


	Show: async () => {
		let h = [];

		FH.helper.preloader.show("#GuildMemberStat");

		GuildMemberStat.InitSettings();
		GuildMemberStat.hasUpdateProgress = false;

		let currentTime = FH.Main.round(+FH.Main.getCurrentDate() / 1000);
		let showAverage = GuildMemberStat.Settings.resultMode === 'average';
		let hideMessages = GuildMemberStat.Settings.hideMessages === 1;

		// round ids (= end timestamps) of the last finished GEX/GBG/QI round
		let LastRounds = await GuildMemberStat.GetLastFinishedRounds();

		// " (01.01.2026 - 08.01.2026)" for the column tooltips, empty as long as there is no finished round or averages are shown
		let RoundTimespan = (roundEnd, durationDays) => {
			if (showAverage || roundEnd === null || roundEnd === undefined) return '';

			let end = moment.unix(roundEnd);
			let start = moment.unix(roundEnd).subtract(durationDays, 'd');

			return ` (${start.format(FH.t('Date'))} - ${end.format(FH.t('Date'))})`;
		};

		const BoostIconStyle = (suffix) => `background: url(${srcLinks.get(`/city/gui/great_building_bonus_icons/great_building_bonus_contribution_boost${suffix}.png`, true)}) center no-repeat; background-size: contain;`;

		h.push(`<div class="tabs dark-bg"><ul id="gmsTabs" class="horizontal">
			<li${GuildMemberStat.CurrentStatGroup === 'Member' ? ' class="active"' : ''}><a class="toggle-statistic" data-value="Member"><span>${FH.t('Boxes.GuildMemberStat.GuildMembers')}</span></a></li>
			<li${GuildMemberStat.CurrentStatGroup === 'Eras' ? ' class="active"' : ''}><a class="toggle-statistic" data-value="Eras"><span>${FH.t('Boxes.GuildMemberStat.Eras')}</span></a></li>
			<li${GuildMemberStat.CurrentStatGroup === 'GreatBuildings' ? ' class="active"' : ''}><a class="toggle-statistic" data-value="GreatBuildings"><span>${FH.t('Boxes.GuildMemberStat.GreatBuildings')}</span></a></li>
			<li${GuildMemberStat.CurrentStatGroup === 'GuildBuildings' ? ' class="active"' : ''}><a class="toggle-statistic" data-value="GuildBuildings"><span>${FH.t('Boxes.GuildMemberStat.GuildBuildings')}</span></a></li>
			<li${GuildMemberStat.CurrentStatGroup === 'GuildGoods' ? ' class="active"' : ''}><a class="toggle-statistic" data-value="GuildGoods"><span>${FH.t('Boxes.GuildMemberStat.GuildGoods')}</span></a></li>`);

		if (GuildMemberStat.Settings.showSearchbar) {
			h.push(`<li style="margin-left:auto;background:none;"><input type="search" name="filter" id="gms-filter-input" placeholder="${FH.t('Boxes.GuildMemberStat.Search')}" /></li>`);
		}

		h.push(`</ul></div>
			<div id="gmsContentWrapper">
			<table id="GuildMemberTable" class="foe-table">
			<thead class="sticky">
			<tr class="sorter-header">
			<th class="is-number" data-type="gms-group"></th>
			<th class="case-sensitive" data-type="gms-group">${FH.t('Boxes.GuildMemberStat.Member')}</th>
			<th class="is-number" data-type="gms-group">${FH.t('Boxes.GuildMemberStat.Points')}</th>`);

		if (GuildMemberStat.Settings.showBattlesWon) {
			h.push(`<th class="is-number" data-type="gms-group">${FH.t('Boxes.GuildMemberStat.Battles')}</th>`);
		}

		h.push(`<th class="is-number" data-type="gms-group">${FH.t('Boxes.GuildMemberStat.Eras')}</th>`);

		if (GuildMemberStat.hasGuildMemberRights) {
			h.push(`<th class="is-number gms-tooltip tdmin" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.MemberActiviy'))}"><span class="activity"></span></th>`);
		}

		if (!hideMessages) {
			h.push(`<th class="is-number text-center gms-tooltip" data-type="gms-group"  title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GuildMessages'))}"><span class="messages"></span></th>`);
		}

		h.push(`<th class="is-number text-center gms-tooltip" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GexParticipation') + RoundTimespan(LastRounds.gex, 7))}"><span class="gex"></span></th>
			<th class="is-number text-center gms-tooltip" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GbgParticipation') + RoundTimespan(LastRounds.gbg, 11))}"><span class="gbg"></span></th>
			<th class="is-number text-center gms-tooltip" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.QiParticipation') + RoundTimespan(LastRounds.qi, 11))}"><span class="qi"></span></th>
			<th class="is-number text-center gms-tooltip" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GuildGoods'))}"><span class="goods"></span></th>
			<th class="is-number text-center gms-tooltip" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.ContributionBoost'))}"><span style="${BoostIconStyle('')}"></span></th>
			<th class="is-number text-center gms-tooltip" data-type="gms-group" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.ContributionBoostGold'))}"><span style="${BoostIconStyle('_gold')}"></span></th>
			</tr>
			</thead><tbody class="gms-group">`);

		let CurrentMember = await GuildMemberStat.db.player.orderBy('score').reverse().toArray();
		let exportData = GuildMemberStat.ExportData = [];

		exportData.push(['rank', 'member_id', 'member', 'points', 'eraID', 'eraName', 'guildgoods', 'activity_warnings', ...(hideMessages ? [] : ['messages']), 'gex_participation', 'gbg_participation', 'qi_participation', 'won_battles', 'guildmember', 'contribution_boost', 'contribution_boost_gold']);

		if (CurrentMember === undefined) return;

		let CurrentActivityWarnings = await GuildMemberStat.db.activity.toArray();

		let CurrentGexActivity = await GuildMemberStat.db.gex.where('player_id').above(0).and(function (item) {
			if (GuildMemberStat.Settings.showZeroValues === 1)
				return item;
			else
				return item.solvedEncounters > 0;

		}).reverse().sortBy('gexweek');

		let CurrentGbgActivity = await GuildMemberStat.db.gbg.where('player_id').above(0).and(function (item) {
			if (GuildMemberStat.Settings.showZeroValues === 1)
				return item;
			else
				return (item.battlesWon > 0 || item.negotiationsWon > 0);

		}).reverse().sortBy('gbgid');

		let CurrentForumActivity = await GuildMemberStat.db.forum.toArray();

		// results of the last finished round only, indexed by player_id
		let GexLastRound = {},
			GbgLastRound = {},
			QiLastRound = {};

		if (LastRounds.gex !== null) {
			let rows = await GuildMemberStat.db.gex.where('gexweek').equals(LastRounds.gex).toArray();
			for (let row of rows) { GexLastRound[row.player_id] = row; }
		}

		if (LastRounds.gbg !== null) {
			let rows = await GuildMemberStat.db.gbg.where('gbgid').equals(LastRounds.gbg).toArray();
			for (let row of rows) { GbgLastRound[row.player_id] = row; }
		}

		if (LastRounds.qi !== null) {
			try {
				let qiHistory = await QiProgress.db.history.get(LastRounds.qi);
				for (let entry of (qiHistory?.participation || [])) { QiLastRound[entry.player_id] = entry; }
			} catch (e) { }
		}

		let QiFinishedRounds = {};
		if (showAverage) {
			try {
				let qiHistory = await QiProgress.db.history.where('qiround').below(currentTime).toArray();
				for (let season of qiHistory) {
					for (let entry of (season.participation || [])) {
						(QiFinishedRounds[entry.player_id] ??= []).push(entry);
					}
				}
			} catch (e) { }
		}

		let data = CurrentMember;
		let deletedCount = 0;

		for (let x = 0; x < data.length; x++) {
			let ActWarnCount = 0,
				gexActivityCount = 0,
				gbgActivityCount = 0,
				forumActivityCount = 0,
				guildBuildingsCount = 0,
				hasDetail = false,
				activityWarnings = [],
				gexActivity = [],
				gbgActivity = [],
				forumActivity = [];

			const member = data[x];
			let MemberID = member['player_id'];

			// get available activity warnings
			activityWarnings = CurrentActivityWarnings.filter(function (item) {
				return item?.player_id === MemberID;
			});

			if (activityWarnings.length && activityWarnings[0] !== undefined) {
				ActWarnCount = activityWarnings[0].warnings.length;
				hasDetail = (ActWarnCount > 0) ? true : hasDetail;
			}

			// get GEX activities
			gexActivity = CurrentGexActivity.filter(function (item) {
				return item?.player_id === MemberID;
			});

			if (gexActivity.length) {
				gexActivityCount = gexActivity.length;
				hasDetail = (gexActivityCount > 0) ? true : hasDetail;
			}

			// get GBG activities
			gbgActivity = CurrentGbgActivity.filter(function (item) {
				return item?.player_id === MemberID;
			});

			if (gbgActivity.length) {
				gbgActivityCount = gbgActivity.length;
				hasDetail = (gbgActivityCount > 0) ? true : hasDetail;
			}

			// get Message Center activity
			forumActivity = CurrentForumActivity.filter(function (item) {
				return item?.player_id === MemberID;
			});

			if (forumActivity.length) {
				forumActivityCount = forumActivity[0]['message_id'].length
			}

			// result of the last finished GE week
			let gexRound = GexLastRound[MemberID];
			let gexSolved = gexRound ? (gexRound.solvedEncounters || 0) : 0;
			let gexTooltip = gexRound
				? `${FH.t('Boxes.GuildMemberStat.Rank')}: ${gexRound.rank || '-'} | ${FH.t('Boxes.GuildMemberStat.GexTrial')}: ${FH.HTML.Format(gexRound.trial || 0)}`
				: '';

			// result of the last finished GBG round
			let gbgRound = GbgLastRound[MemberID];
			let gbgBattles = gbgRound ? (gbgRound.battlesWon || 0) : 0;
			let gbgNegotiations = gbgRound ? (gbgRound.negotiationsWon || 0) : 0;
			let gbgFights = gbgBattles + gbgNegotiations;
			let gbgTooltip = gbgRound
				? `${FH.t('Boxes.GuildMemberStat.Battles')}: ${FH.HTML.Format(gbgBattles)} | ${FH.t('Boxes.GuildMemberStat.Negotiations')}: ${FH.HTML.Format(gbgNegotiations)}`
				: '';

			// result of the last finished QI round
			let qiRound = QiLastRound[MemberID];
			let qiProgress = qiRound ? (qiRound.progress || 0) : 0;
			let qiTooltip = qiRound
				? `${FH.t('Boxes.GuildMemberStat.Rank')}: ${qiRound.rank || '-'} | ${FH.t('Boxes.QiProgress.Actions')}: ${FH.HTML.Format(qiRound.actions || 0)}`
				: '';

			let stateClass = "normal";
			if (gbgFights === 0 && gexSolved === 0 && qiProgress === 0) { stateClass = "warning"; }

			// displayed results: last finished round or average of all finished rounds
			let gexValue = gexSolved,
				gbgValue = gbgFights,
				qiValue = qiProgress;

			if (showAverage) {
				let gexRounds = gexActivity.filter(row => row.gexweek < currentTime);
				let gbgRounds = gbgActivity.filter(row => row.gbgid < currentTime);
				let qiRounds = QiFinishedRounds[MemberID] || [];

				gexValue = Math.round(gexRounds.reduce((sum, row) => sum + (row.solvedEncounters || 0), 0) / (gexRounds.length || 1));
				gbgValue = Math.round(gbgRounds.reduce((sum, row) => sum + (row.battlesWon || 0) + (row.negotiationsWon || 0), 0) / (gbgRounds.length || 1));
				qiValue = Math.round(qiRounds.reduce((sum, entry) => sum + (entry.progress || 0), 0) / (qiRounds.length || 1));

				gexTooltip = gexRounds.length ? FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberDetail.Average'), { 'seasons': gexRounds.length }) : '';
				gbgTooltip = gbgRounds.length ? FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberDetail.Average'), { 'seasons': gbgRounds.length }) : '';
				qiTooltip = qiRounds.length ? FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberDetail.Average'), { 'seasons': qiRounds.length }) : '';
			}

			if (stateClass === "warning" && ActWarnCount > 0) {
				stateClass = "error";
			}

			// get guild supporting buildings
			member['guildgoods'] = 0;
			if (member['guildbuildings'] !== undefined && member['guildbuildings']['buildings'] !== undefined) {
				guildBuildingsCount = member['guildbuildings']['buildings'].length;
				for (let building of member['guildbuildings']['buildings']) {
					member['guildgoods'] += building?.resources?.totalgoods || 0;
				}
				hasDetail = (guildBuildingsCount > 0) ? true : hasDetail;
			}
			let guildGoodsDate = member['guildbuildings']?.date;
			let guildGoodsBoost = member['guildbuildings']?.boost;
			let guildGoodsTooltip = guildGoodsDate
				? `${FH.t('Boxes.GuildMemberStat.LastUpdate')} ${moment(guildGoodsDate).format(FH.t('DateTime'))} (${moment(guildGoodsDate).fromNow()})` +
					(guildGoodsBoost !== undefined ? ` | ${FH.t('General.Boost')}: ${Math.round(guildGoodsBoost * 100) / 100}%` : '') : '';
			
			let contributionBoost = null;
			if (member['contribution']) {
				let contribution = member['contribution'];
				contributionBoost = {
					copper: Math.round((contribution.copper || 0) * 100) / 100,
					gold: Math.round((contribution.gold || 0) * 100) / 100,
					goldUncertain: false,
					date: contribution.date
				};

				if (!contribution.own) {
					let memberEra = Technologies.Eras[member['era']] || 0;

					if (memberEra === Technologies.Eras['StellarAgeDiscovery'])
						contributionBoost.goldUncertain = true; // gold boost in SAD is unknown
					else if (memberEra > Technologies.Eras['StellarAgeDiscovery'])
						contributionBoost.gold += 10;
				}
			}
			let contributionTooltip = contributionBoost?.date ? `${FH.t('Boxes.GuildMemberStat.LastUpdate')} ${moment(contributionBoost.date).format(FH.t('DateTime'))} (${moment(contributionBoost.date).fromNow()})` : '';
			let contributionGoldTooltip = contributionTooltip + (contributionBoost?.goldUncertain ? `<br>* ${FH.t('Boxes.GuildMemberStat.ContributionBoostGoldUncertain')}` : '');

			let deletedMember = (typeof member['deleted'] !== 'undefined' && member['deleted'] !== 0);
			deletedCount += deletedMember ? 1 : 0;

			if (deletedMember && !GuildMemberStat.Settings.showDeletedMembers)
				continue;

			let scoreDiff = member['score'] - member['prev_score'];
			let scoreDiffClass = scoreDiff >= 0 ? 'green' : 'red';
			let rank = (x * 1 + 1);

			member['rank'] = typeof member['rank'] !== 'undefined' ? member['rank'] : [rank, rank]
			let rankDiffClass = (member['rank'] && member['rank'][1] > member['rank'][0]) ? ' decreased' : member['rank'][0] > member['rank'][1] ? ' increased' : '';

			// build an dictionary for detail views
			if (GuildMemberStat.MemberDict[MemberID] === undefined) GuildMemberStat.MemberDict[MemberID] = {};
			if (ActWarnCount > 0) GuildMemberStat.MemberDict[MemberID]['activity'] = activityWarnings;
			if (gexActivityCount > 0) GuildMemberStat.MemberDict[MemberID]['gex'] = gexActivity;
			if (gbgActivityCount > 0) GuildMemberStat.MemberDict[MemberID]['gbg'] = gbgActivity;
			if (guildBuildingsCount > 0) GuildMemberStat.MemberDict[MemberID]['guildbuildings'] = member['guildbuildings'];
			if (guildBuildingsCount > 0) GuildMemberStat.MemberDict[MemberID]['guildgoods'] = member['guildgoods'];
			GuildMemberStat.MemberDict[MemberID]['name'] = member['name'];
			GuildMemberStat.MemberDict[MemberID]['deleted'] = deletedMember;

			h.push(`<tr id="gms${x}" class="${deletedMember ? 'strikeout gms-tooltip ' : 'clickable '}${stateClass}" " data-id="${MemberID}" ${deletedMember ? 'title="' + FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.MemberLeavedGuild')) + '"' : ''}>
				<td class="is-number text-center${rankDiffClass}" data-number="${!deletedMember ? rank : member['score']}">${!deletedMember ? '#' + (rank - deletedCount) : ''}</td>
				<td class="case-sensitive copyable" data-text="${FH.helper.str.cleanup(member['name'])}"><img style="max-width: 22px" src="${srcLinks.GetPortrait(member.avatar)}" alt="${member['name']}"> <span>${FH.Main.GetPlayerLink(member['player_id'], member['name'])}</span></td>
				<td class="is-number" data-number="${member['score']}">${FH.HTML.Format(member['score'])}${scoreDiff > 0 || scoreDiff < 0 ? '<span class="prev_score ' + scoreDiffClass + '">' + (scoreDiff > 0 ? '+' : '') + FH.HTML.FormatNumberShort(scoreDiff) + '</span>' : ''}</td>`);

				if (GuildMemberStat.Settings.showBattlesWon) {
					let battleDiff = member.won_battles - member.prev_battles;
					h.push(`<td class="is-number" data-number="${member['won_battles']}">${FH.HTML.Format(member['won_battles'] ? member['won_battles'] : 0)}${battleDiff > 0 ? '<span class="prev_score green">+' + FH.HTML.Format(battleDiff) + '</span>' : ''}</td>`);
				}

			h.push(`<td class="is-number" data-number="${Technologies.Eras[member['era']]}">${FH.t('Eras.' + Technologies.Eras[member['era']]+'.short')}</td>`);

			if (GuildMemberStat.hasGuildMemberRights)
				h.push(`<td class="is-number" data-number="${member['activity']}"><span class="activity activity_${member['activity']}"></span> ${ActWarnCount > 0 ? '<span class="warn">(' + ActWarnCount + ')</span>' : ''}</td>`);

			if (!hideMessages)
				h.push(`<td class="is-number text-center" data-number="${forumActivityCount}">${forumActivityCount}</td>`);

			h.push(`<td class="is-number text-center${gexTooltip !== '' ? ' gms-tooltip' : ''}" data-number="${gexValue}"${gexTooltip !== '' ? ' title="' + FH.HTML.Tooltip(gexTooltip) + '"' : ''}>${FH.HTML.Format(gexValue)}</td>
				<td class="is-number text-center${gbgTooltip !== '' ? ' gms-tooltip' : ''}" data-number="${gbgValue}"${gbgTooltip !== '' ? ' title="' + FH.HTML.Tooltip(gbgTooltip) + '"' : ''}>${FH.HTML.Format(gbgValue)}</td>
				<td class="is-number text-center${qiTooltip !== '' ? ' gms-tooltip' : ''}" data-number="${qiValue}"${qiTooltip !== '' ? ' title="' + FH.HTML.Tooltip(qiTooltip) + '"' : ''}>${FH.HTML.Format(qiValue)}</td>
				<td class="is-number text-center${guildGoodsTooltip !== '' ? ' gms-tooltip' : ''}" data-number="${member['guildgoods']}"${guildGoodsTooltip !== '' ? ' title="' + FH.HTML.Tooltip(guildGoodsTooltip) + '"' : ''}>${guildBuildingsCount > 0 ? FH.HTML.Format(member['guildgoods']) : '-'}</td>
				<td class="is-number text-center${contributionTooltip !== '' ? ' gms-tooltip' : ''}" data-number="${contributionBoost ? contributionBoost.copper : -1}"${contributionTooltip !== '' ? ' title="' + FH.HTML.Tooltip(contributionTooltip) + '"' : ''}>${contributionBoost ? contributionBoost.copper + '%' : '-'}</td>
				<td class="is-number text-center${contributionGoldTooltip !== '' ? ' gms-tooltip' : ''}" data-number="${contributionBoost ? contributionBoost.gold : -1}"${contributionGoldTooltip !== '' ? ' title="' + FH.HTML.Tooltip(contributionGoldTooltip) + '"' : ''}>${contributionBoost ? contributionBoost.gold + '%' + (contributionBoost.goldUncertain ? '*' : '') : '-'}</td>
			</tr>`);

			exportData.push([(rank - deletedCount), member['player_id'], member['name'], member['score'], Technologies.Eras[member['era']], FH.t('Eras.' + Technologies.Eras[member['era']]+'.short'), member['guildgoods'], ActWarnCount, ...(hideMessages ? [] : [forumActivityCount]), gexValue, gbgValue, qiValue, member['won_battles'], deletedMember ? 0 : 1, contributionBoost ? contributionBoost.copper : '', contributionBoost ? contributionBoost.gold : '']);

		}

		h.push(`</tbody></table>
		</div>`); // gmsContentWrapper

		if (GuildMemberStat.Settings.lastupdate !== 0) {
			let uptodateClass = 'uptodate';
			let date = moment(GuildMemberStat.Settings.lastupdate).unix();
			let actdate = moment(FH.Main.getCurrentDate()).unix();

			if (actdate - date >= 10800) {
				uptodateClass = 'updaterequired';
			}

			h.push(`<div class="last-update-message"><span class="icon ${uptodateClass}"></span> <span class="${uptodateClass}">${moment(GuildMemberStat.Settings.lastupdate).format(FH.t('DateTime'))}</span></div>`);
		}

		$('#GuildMemberStatBody').html(h.join('')).promise().done(function () {

			$('#gms-filter-input').show();
			$('#gms-filter-input').off().on('keyup', function () {
				GuildMemberStat.filterTable('gms-filter-input', 'GuildMemberTable');
			});

			$('#GuildMemberTable').tableSorter();

			$('#GuildMemberTable .gms-tooltip').tooltip({
				html: true,
				container: '#GuildMemberStatBody'
			});

			$('#GuildMemberTable > thead th:not(:last)').on('click', function () {
				$('#GuildMemberTable > tbody tr').removeClass("open");
				$('#GuildMemberTable th.expand-all').removeClass("open").addClass("closed");
			});

			$('#GuildMemberTable > tbody tr:not(.strikeout)').each(function() {
				$(this).on('click', async () => { 
					let memberId = $(this).data('id');
					await GuildMemberStat.ShowMemberDetail(memberId)});
			})

			// Fade out loading screen
			FH.helper.preloader.hide("#GuildMemberStat");
		});
	},


	ShowMemberDetail: async (id) => {
		if ($('#GuildMemberDetail'+id).length > 0) {
			FH.HTML.CloseOpenBox('GuildMemberDetail'+id);
			return;
		}

		let currentTime = FH.Main.round(+FH.Main.getCurrentDate() / 1000);
		let Member = GuildMemberStat.MemberDict[id];
		let memberData = GuildMemberStat.Data.members.find(x => x.player_id == id);
		let guildbuildings = Member.guildbuildings;

		let geSum = 0, gexNumber = 0, gexSeasons = 0, gbgSum = 0, gbgNumber = 0, gbgSeasons = 0, qiSum = 0, qiNumber = 0, qiSeasons = 0;

		FH.HTML.Box({
			id: 'GuildMemberDetail'+id,
			title: GuildMemberStat.MemberDict[id].name,
			dragdrop: true,
			resize: true,
			minimize: true,
			auto_close: true
		});

		let d = [];
		let activityWarnState = ['Red', 'Yellow'];

		d.push(`<div class="summary">
			<div class="dark-bg p10 flex bbd">
				<div><img src="${srcLinks.GetPortrait(memberData.avatar)}" style="padding: 0 10px 0 0;width:75px;"></div>
				<div>
				<h1>${GuildMemberStat.MemberDict[id].name}</h1>
				${FH.t('Eras.'+Technologies.Eras[memberData.era])}
				<div class="average">
					<span class="gex"></span> 
					<span class="gbg"></span> 
					<span class="qi"></span> 
					<span class="goods"></span> 
				<i class="info-tip" data-original-title="${FH.t('Boxes.GuildMemberStat.MemberDetail.Info')}">i</i></div>
				</div>
			</div>
			</div>
		<h2 class="dark-bg p5">Logs</h2>`);

		
		if (Member.activity !== undefined) {
			d.push(`<div class="fham-accordion warnings">
				<div class="fham-accordion-head">${FH.t('Boxes.GuildMemberStat.Inactivity')}</div>
				<div class="fham-accordion-body">
				<table class="foe-table">
					<thead class="sticky"><tr>
						<th>${FH.t('Boxes.GuildMemberStat.Inactivity')}</th>
						<th>${FH.t('Boxes.GuildMemberStat.Date')}</th>
						</tr></thead>
					<tbody class="copyable">`);

			let warnings = Member.activity;

			for (let i in warnings) {
				if (warnings.hasOwnProperty(i)) {
					let warnlist = warnings[i].warnings.sort((a, b) => b.date - a.date);

					if (warnlist.length >= 1) {
						for (let k in warnlist) {
							if (!warnlist.hasOwnProperty(k)) break;
							d.push(`<tr><td><img class="small" src="${FH.extUrl}js/web/guildmemberstat/images/act_${warnlist[k].activity}.png" /> #${(warnlist.length - parseInt(k))}<span class="hidden-text">&nbsp;-&nbsp;${activityWarnState[warnlist[k].activity]}</span></td>
								<td>${moment(warnlist[k].date).format(FH.t('Date'))}</td></tr>`);
						}
					}
				}
			}
			d.push('</tbody></table></div></div>');
		}

		
		if (Member.gex !== undefined) {
			d.push(`<div class="fham-accordion gex">
				<div class="fham-accordion-head">${FH.t('Boxes.General.Guild_Expedition.short')}</div>
				<div class="fham-accordion-body">
				<table class="foe-table">
				<thead class="sticky"><tr><th><span class="gex"></span> ${FH.t('Boxes.GuildMemberStat.GEXWeek')}</th><th>${FH.t('Boxes.GuildMemberStat.Rank')}</th>
				<th>${FH.t('Boxes.GuildMemberStat.Level')}</th><th>${FH.t('Boxes.GuildMemberStat.GexTrial')}</th></th></tr></thead><tbody>`);

			let gex = Member.gex;
			for (let i in gex) {
				if (!gex.hasOwnProperty(i)) break;

				let gexenddate = moment.unix(gex[i].gexweek);
				let gexstartdate = moment.unix(gex[i].gexweek).subtract(7, 'd');
				let gexweek = gexstartdate.format('YYYY-ww');
				let gexdate = gexstartdate.format(FH.t('Date'));
				let activeGexClass = gex[i].gexweek >= currentTime ? ' activeCircle' : '';
				let tooltip = gexstartdate.format(FH.t('Date')) + ' - ' + gexenddate.format(FH.t('Date'));
				let strDate = GuildMemberStat.Settings.gexgbgDateFormat === 'date' ? gexdate : (GuildMemberStat.Settings.gexgbgDateFormat === 'enddate' ? gexenddate.format(FH.t('Date')) : gexweek);

				d.push(`<tr>
					<td><span class="gms-tooltip" title="${FH.HTML.Tooltip(tooltip)}">${strDate}</span><span class="${activeGexClass}"></span></td>
					<td>${gex[i].rank}</td>
					<td>${FH.HTML.Format(gex[i].solvedEncounters)}</td>
					<td>${FH.HTML.Format(gex[i].trial||0)}</td>
					</tr>`);
				if (gex[i].gexweek < currentTime) {
					geSum += (gex[i].solvedEncounters||0);
					gexSeasons++;
				}
			}
			d.push('</tbody></table></div></div>');
			gexNumber = Math.round((geSum)/(gexSeasons||1));
		}

		
		if (Member.gbg !== undefined) {
			d.push(`<div class="fham-accordion gbg">
				<div class="fham-accordion-head">${FH.t('Boxes.General.Guild_Battlegrounds.short')}</div>
				<div class="fham-accordion-body"><table class="foe-table"><thead class="sticky"><tr><th><span class="gbg"></span> ${FH.t('Boxes.GuildMemberStat.GBFRound')}</th><th>${FH.t('Boxes.GuildMemberStat.Rank')}</th><th>${FH.t('Boxes.GuildMemberStat.Battles')}</th><th>${FH.t('Boxes.GuildMemberStat.Negotiations')}</th></tr></thead><tbody>`);

			let gbg = Member['gbg'];

			for (let i in gbg) {
				if (!gbg.hasOwnProperty(i)) break;

				let activeGbgClass = gbg[i].gbgid >= currentTime ? ' activeCircle' : '';
				let gbgenddate = moment.unix(gbg[i].gbgid);
				let gbgstartdate = moment.unix(gbg[i].gbgid).subtract(11, 'd');
				let tooltip = gbgstartdate.format(FH.t('Date')) + ' - ' + gbgenddate.format(FH.t('Date'));
				let week = moment.unix(gbg[i].gbgid).week();
				let lastweek = week - 1;

				week = (week.toString().length === 1) ? '0' + week : week;
				lastweek = (lastweek.toString().length === 1) ? '0' + lastweek : lastweek;

				let strDate = GuildMemberStat.Settings.gexgbgDateFormat === 'date' ? gbgstartdate.format(FH.t('Date')) : (GuildMemberStat.Settings.gexgbgDateFormat === 'enddate' ? gbgenddate.format(FH.t('Date')) : `${moment.unix(gbg[i].gbgid).year()} - ${lastweek}/${week}`);

				d.push(`<tr><td><span class="gms-tooltip" title="${FH.HTML.Tooltip(tooltip)}">${strDate}</span><span class="${activeGbgClass}"></span></td>` +
					`<td>${gbg[i].rank}</td>` +
					`<td>${FH.HTML.Format(gbg[i].battlesWon)}</td>` +
					`<td>${FH.HTML.Format(gbg[i].negotiationsWon)}</td>` +
					`</tr>`);
				if (gbg[i].gbgid < currentTime) {
					gbgSum += (gbg[i].battlesWon||0) + (gbg[i].negotiationsWon||0);
					gbgSeasons++;
				}
			}
			gbgNumber = Math.round((gbgSum)/(gbgSeasons||1));
			d.push('</tbody></table></div></div>');
		}


		let playedSeasons = 0;
		let qi = [];
		qi.push(`<div class="fham-accordion qi">
			<div class="fham-accordion-head">${FH.t('Boxes.General.Quantum_Incursion.short')}</div>
			<div class="fham-accordion-body">
				<table class="foe-table"><thead class="sticky"><tr>
					<th>${FH.t('Boxes.General.Season')}</th>
					<th>${FH.t('Boxes.GuildMemberStat.Rank')}</th>
					<th>${FH.t('Boxes.QiProgress.Progress')}</th>
				</tr></thead><tbody>`);

		let qiData = await QiProgress.db.history.toArray();
		qiData.reverse();
		for (let season of qiData) {
			let memberParticipation = season.participation?.find(x => x.player_id === id);
			if (memberParticipation === undefined) continue;

			qi.push(`<tr>
				<td>${moment.unix(memberParticipation.qiround).year()} - ${moment.unix(memberParticipation.qiround).week()}</td>
				<td>${memberParticipation.rank}</td>
				<td>${FH.HTML.Format(memberParticipation.progress)}</td>
				</tr>`);
			if (season.qiround < currentTime) {
				qiSum += (memberParticipation.progress||0);
				qiSeasons++;
			}
			playedSeasons++;
		}
		qiNumber = Math.round((qiSum)/(qiSeasons||1));
		qi.push('</tbody></table></div></div>');
		if (playedSeasons > 0)
			d.push(qi.join(''));

		
		let totalGoods = 0;
		if (Member.guildbuildings !== undefined) {
			let totalPower = 0;

			d.push(`<div class="fham-accordion guildbuildings">
				<div class="fham-accordion-head">Guild Buildings</div>
				<div class="fham-accordion-body">${FH.t('Boxes.GuildMemberStat.GuildSupportBuildings')} 
				<small>(${FH.t('Boxes.GuildMemberStat.LastUpdate')} ${guildbuildings?.date ? moment(guildbuildings.date).fromNow() : '-'}${guildbuildings?.boost !== undefined ? ` | ${FH.t('General.Boost')}: ${Math.round(guildbuildings.boost * 100) / 100}%` : ''})</small>`);

			// Group GuildGoods buildings by name and their era
			let guildGoodsBuildings = guildbuildings['buildings'].filter(function (data) { return data.resources !== undefined }).reduce(function (res, obj) {
				let objname = obj.name + '#' + obj.level + '#';
				if (!(objname in res)) {
					res.__array.push(res[objname] = Object.assign({}, obj, { resources: Object.assign({}, obj.resources) }));
					res[objname].count = 1;
				}
				else {
					res[objname].resources.totalgoods += +obj.resources.totalgoods;
					res[objname].count += 1;
				}
				return res;
			}, { __array: [] }).__array.sort(function (a, b) { return a.name.localeCompare(b.name) });

			// Group guildpower buildings only by name. Era isn't relevant here
			let guildPowerBuildings = guildbuildings['buildings'].filter(function (data) { return data.power !== undefined }).reduce(function (res, obj) {
				if (!(obj.name in res)) {
					res.__array.push(res[obj.name] = Object.assign({}, obj, { power: Object.assign({}, obj.power) }));
					res[obj.name].count = 1;
				}
				else {
					res[obj.name].power.value += +obj.power.value;
					res[obj.name].count += 1;
				}
				return res;
			}, { __array: [] }).__array.sort(function (a, b) { return a.name.localeCompare(b.name) });

			if (guildGoodsBuildings.length) {
				d.push(`<div class="detail-item guildgoods"><table class="foe-table copyable"><thead class="sticky"><tr><th colspan="3" class="wsnw"><i>${FH.t('Boxes.GuildMemberStat.GuildGoods')}</i></th></tr></thead><tbody>`);

				guildGoodsBuildings.forEach(plbuilding => {
					let goodslist = '';
					let countBuilding = typeof plbuilding.count != 'undefined' ? plbuilding.count : 1;
					let goodCount = (plbuilding.resources && plbuilding.resources.totalgoods) ? plbuilding.resources.totalgoods : 0;
					totalGoods += goodCount;
					if (plbuilding.resources.goods !== undefined && plbuilding.resources.goods !== null) {
						goodslist = plbuilding.resources.goods.map(good => {
							return `<span title="${good.value} x ${FH.Goods.Data[good.good_id]['name']}" class="goods-sprite sprite-35 ${good.good_id}"></span> `;
						}).join('');

					}

					let Entity = FH.Main.CityEntities[plbuilding.entity_id];
					let LevelString;
					if (plbuilding.level === null) {
						LevelString = '';
					}
					else if (Entity && Entity.type === 'greatbuilding') {
						LevelString = '(' + plbuilding.level + ')';
					}
					else {
						LevelString = '(' + FH.t('Eras.' + plbuilding.level +'.short') + ')';
					}

					d.push(`<tr><td>${countBuilding} x ${plbuilding.name.replace(/\#[0-9]+\#/, '')} ${LevelString}</td><td class="text-right">${goodslist !== '' ? `<span class="goods-count">${goodCount / 5}x</span>${goodslist}` : ''}</td><td class="text-right">${FH.HTML.Format(goodCount)}</td></tr>`);
				});

				d.push(`<tr><td class="text-bright">${FH.t('Boxes.GuildMemberStat.TotalGuildGoods')}</td><td></td><td class="text-right text-bright">${FH.HTML.Format(totalGoods)}</td></tr>`);
				d.push(`</tbody></table></div>`);
			}

			if (guildPowerBuildings.length) {
				d.push(`<div class="detail-item guildgoods"><table class="copyable"><thead class="sticky"><tr><th colspan="2"><i>${FH.t('Boxes.GuildMemberStat.GuildPower')}</i></th></tr></thead><tbody>`);

				guildPowerBuildings.forEach(plbuilding => {
					let countBuilding = typeof plbuilding.count != 'undefined' ? plbuilding.count : 1;
					let powerCount = (plbuilding.power && plbuilding.power.value) ? plbuilding.power.value : 0;
					totalPower += powerCount;
					d.push(`<tr><td>${countBuilding} x  ${plbuilding.name}</td><td class="text-right">${FH.HTML.Format(powerCount)}</td></tr>`);
				});

				d.push(`<tr><td class="text-bright">${FH.t('Boxes.GuildMemberStat.TotalGuildPower')}</td><td class="text-right text-bright">${FH.HTML.Format(totalPower)}</td></tr>`);
				d.push(`</tbody></table></div></div>`);
			}

			d.push('</div>');
		}

		$('#GuildMemberDetail' + id + 'Body').append(d.join(''));

		$('#GuildMemberDetail' + id + 'Body .summary .gex').text(gexNumber).attr('data-original-title', FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberDetail.Average'), { 'seasons': gexSeasons }));
		$('#GuildMemberDetail' + id + 'Body .summary .gbg').text(FH.HTML.Format(gbgNumber)).attr('data-original-title', FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberDetail.Average'), { 'seasons': gbgSeasons }));
		$('#GuildMemberDetail' + id + 'Body .summary .qi').text(FH.HTML.Format(qiNumber)).attr('data-original-title', FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberDetail.Average'), { 'seasons': qiSeasons }));
		$('#GuildMemberDetail' + id + 'Body .summary .goods').text(FH.HTML.Format(totalGoods));

		$('#GuildMemberDetail' + id + 'Body .fham-accordion-head').on('click', function () {
			$(this).parent().toggleClass('open');
		});

		// Delete an inactivity entry
		$('#GuildMemberDetail' + id + 'Body .deleteInactivity').off('click').on('click', function () {
			let button = $(this);
			let index = parseInt($(button).attr('data-warn'));
			let player_id = parseInt($(button).attr('data-id'));

			let delObj = {
				player_id: player_id,
				data: GuildMemberStat.MemberDict[player_id]['activity'][0]['warnings'][index],
				content: 'activity'
			}

			GuildMemberStat.DeletePlayerDetail(delObj);

			$(button).closest("tr").remove();
		});

		$('[data-original-title]').tooltip({
			html: true,
			container: 'body'
		});

		FH.helper.preloader.hide("#GuildMemberStat");
	},


	ShowGuildEras: async () => {

		GuildMemberStat.CurrentStatGroup = 'Eras';
		FH.helper.preloader.show("#GuildMemberStat");
		GuildMemberStat.InitSettings();

		let GuildMembers = await GuildMemberStat.db.player.where({ deleted: 0 }).reverse().sortBy('score');
		let d = [];
		let rank = 1;
		let TreasuryGoodsData = GuildMemberStat.TreasuryGoodsData;
		let hasTreasuryTotals = (TreasuryGoodsData !== undefined && TreasuryGoodsData !== null && TreasuryGoodsData.hasOwnProperty('totals'));
		let ExportContent = GuildMemberStat.ExportData = [];

		// group members to era
		let EraGroup = GuildMemberStat.EraGroup = GuildMembers.reduce((res, obj) => {
			let eraId = Technologies.Eras[obj['era']];
			if (!(eraId in res)) {
				res[eraId] = { eraId: eraId, era: obj['era'], score: 0 };
				res[eraId]['members'] = [];
			}
			res[eraId]['members'].push(
				obj
			);
			res[eraId].score += obj.score;

			return res;
		}, []);

		if (EraGroup) {
			d.push(`<table id="GuildErasTable" class="foe-table">` +
				`<thead class="sticky"><tr class="sorter-header">` +
				`<th class="is-number" data-type="gms-era">#</th>` +
				`<th class="case-sensitive" data-type="gms-era">${FH.t('Boxes.GuildMemberStat.Eras')}</th>` +
				`<th class="is-number text-center" data-type="gms-era">${FH.t('Boxes.GuildMemberStat.GuildMembers')}</th>`);
			d.push(`<th class="is-number ${hasTreasuryTotals ? 'text-right' : 'text-center'}" data-type="gms-era">${FH.t('Boxes.GuildMemberStat.TreasuryGoods')}</th>`);
			d.push(`<th class="is-number text-right" data-type="gms-era">${FH.t('Boxes.GuildMemberStat.Points')}</th>` +
				`<th class="expand-all closed"></th></tr>` +
				`</thead><tbody class="gms-era copyable">`);

			ExportContent.push(['eraId', 'era', 'numberOfMembers', 'treasuryGoods', 'memberPoints']);

			for (let era in EraGroup) {
				if (!EraGroup.hasOwnProperty(era))
					break;

				let countEra = typeof EraGroup[era].members.length != 'undefined' ? EraGroup[era].members.length : 1;
				let eraTotals = 0;

				d.push(`<tr id="era${EraGroup[era].eraId}" data-id="${EraGroup[era].eraId}" class="hasdetail">` +
					`<td class="is-number" data-number="${EraGroup[era].eraId}">${EraGroup[era].eraId}</td>` +
					`<td class="case-sensitive" data-text="${FH.t('Eras.' + EraGroup[era].eraId)}">${FH.t('Eras.' + EraGroup[era].eraId)}</td>` +
					`<td class="is-number text-center" data-number="${countEra}">${countEra}</td>`);

				if (hasTreasuryTotals) {
					eraTotals = TreasuryGoodsData['totals'].hasOwnProperty([EraGroup[era].era]) ? TreasuryGoodsData.totals[EraGroup[era].era] : 0;
					d.push(`<td title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.LastUpdate')) + ' ' + moment(TreasuryGoodsData.updated).fromNow()}" class="is-number text-right gms-tooltip" data-number="${eraTotals}">${FH.HTML.Format(eraTotals)}</td>`);
				}
				else {
					d.push(`<td title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GuildTreasuryNotification'))}" class="gms-tooltip is-number text-center" data-number="${EraGroup[era].eraId}">-</td>`);
				}

				d.push(`<td class="is-number text-right" data-number="${EraGroup[era].score}">${FH.HTML.Format(EraGroup[era].score)}</td><td></td>` +
					`</tr>`);

				ExportContent.push([EraGroup[era].eraId, FH.t('Eras.' + EraGroup[era].eraId), countEra, eraTotals, EraGroup[era].score])
			};
			d.push(`</tbody></table>`);
		}

		$('#gmsContentWrapper').html(d.join('')).promise().done(function () {

			$("#GuildErasTable").tableSorter();

			$('#GuildErasTable .gms-tooltip').tooltip({
				html: true,
				container: '#GuildMemberStatBody'
			});

			$('#GuildErasTable thead .expand-all').off('click').on('click', async function (e) {
				e.preventDefault();

				let tr = $('#GuildErasTable > tbody').children('tr');
				let expand = $(this).hasClass('closed') ? true : false;
				$(this).toggleClass("closed open");

				if (expand === true) {
					FH.helper.preloader.show("#GuildMemberStat");
					setTimeout(() => { GuildMemberStat.ShowGuildEraDetail(tr, expand), 300 });
				}
				else {
					GuildMemberStat.ShowGuildEraDetail(tr, expand);
				}
			});

			$('#GuildErasTable > thead th:not(:last)').on('click', function () {
				$('#GuildErasTable > tbody tr').removeClass("open");
				$('#GuildErasTable th.expand-all').removeClass("open").addClass("closed");
			});

			$('#GuildErasTable > tbody tr').on('click', function () {
				let tr = [$(this)];
				GuildMemberStat.ShowGuildEraDetail(tr);
			});

			FH.helper.preloader.hide('#GuildMemberStat');
		});

	},


	ShowGuildEraDetail: (arr, expand) => {

		if (!arr && arr.length === 0) { return; }

		let EraGroup = GuildMemberStat.EraGroup;
		let TreasuryGoodsData = GuildMemberStat.TreasuryGoodsData;

		if (expand === false) {
			$("#GuildErasTable > tbody tr.detailview").remove();
			$("#GuildErasTable > tbody tr").removeClass('open');
			return;
		}

		$.each(arr, function () {
			let e = $(this);

			if (e.next("tr.detailview").length) {
				e.next("tr.detailview").remove();
				e.removeClass('open');
			}
			else {
				if (!e.hasClass("hasdetail"))
					return;

				e.addClass('open');

				let eraId = e.attr('data-id');
				let h = [];

				h.push(`<tr class="detailview dark-bg"><td colspan="${e.find("td").length}"><div class="detail-wrapper"><div class="detail-item">` +
					`<table><thead class="sticky"><tr><th>${FH.t('Boxes.GuildMemberStat.Rank')}</th><th>${FH.t('Boxes.GuildMemberStat.Member')}</th><th>${FH.t('Boxes.GuildMemberStat.Eras')}</th><th class="text-right">${FH.t('Boxes.GuildMemberStat.Points')}</th></tr></thead><tbody>`);

				if (EraGroup[eraId].members !== undefined) {

					let EraMembers = EraGroup[eraId].members.sort(function (a, b) { return a.score > b.score });

					EraMembers.forEach(member => {
						h.push(`<tr><td>${member.rank[1]}</td><td>${FH.Main.GetPlayerLink(member.player_id, member.name)}</td><td>${FH.t('Eras.' + eraId)}</td><td class="text-right">${FH.HTML.Format(member.score)}</td></tr>`);
					});

				}
				h.push('</tbody></table></div>');

				// Show in stock Treasury Goods for Era
				if (TreasuryGoodsData !== null && typeof TreasuryGoodsData[EraGroup[eraId].era] !== 'undefined') {
					let EraTreasuryGoods = TreasuryGoodsData[EraGroup[eraId].era];

					h.push(`<div class="detail-item"><table><thead class="sticky"><tr><th colspan="3">${FH.t('Boxes.GuildMemberStat.EraTreasuryGoods')}</th></tr></thead><tbody>`);
					EraTreasuryGoods.forEach(good => {
						h.push(`<tr><td class="goods-image"><span class="goods-sprite sprite-35 ${good.good}"></span></td><td>${good.name}</td><td class="text-right">${FH.HTML.Format(good.value)}</td></tr>`);
					});

					h.push(`<tr><td colspan="3" class="text-right"><i>${FH.t('Boxes.GuildMemberStat.LastUpdate') + ' ' + moment(TreasuryGoodsData.updated).fromNow()}</i></td></tr>`);
					h.push(`</tbody></table></div>`);

				}
				h.push('</div></td></tr>');

				$(h.join('')).insertAfter($('#era' + eraId));
			}

		});

		FH.helper.preloader.hide('#GuildMemberStat');

	},


	ShowGuildBuildings: async () => {

		FH.helper.preloader.show("#GuildMemberStat");
		GuildMemberStat.InitSettings();
		GuildMemberStat.CurrentStatGroup = 'GuildBuildings';

		let d = [];
		let totalGoods = 0;
		let totalPower = 0;
		let ExportContent = GuildMemberStat.ExportData = [];
		let gmsBuildingDict = await GuildMemberStat.GetGuildMemberBuildings('guildbuildings');

		ExportContent.push(['building', 'level', 'eraId', 'era', 'member', 'guildPower', 'guildGoods']);

		// add notification for how to update guild building statisitc
		d.push(`<div class="view_notification">${FH.t('Boxes.GuildMemberStat.GuildBuildingNotification')} <button style="float:right" id="toggleBuildingView" class="btn">${FH.t('Boxes.GuildMemberStat.ChangeView')}</button></div>`);

		if (gmsBuildingDict === undefined || gmsBuildingDict.length <= 0) {
			$("#gmsContentWrapper").html(d.join(''));
			FH.helper.preloader.hide("#GuildMemberStat");
			return;
		}

		let fullGBList = $.extend(true, [], gmsBuildingDict);

		let allGuildBuildings = fullGBList.reduce(function (res, obj) {

			if (obj.gbid === undefined) {
				res.__array.push(res['outdated'] = obj);
				return res;
			}

			let buildingID = obj.player_id + '' + obj.gbid;

			if (!(buildingID in res)) {
				res.__array.push(res[buildingID] = obj);
			}
			else {
				res[buildingID] = Object.assign(res[buildingID], obj);
			}

			return res;
		}, { __array: [] }).__array.sort(function (a, b) {
			return a.name.localeCompare(b.name) || (a.level - b.level);
		});

		let guildGoodsBuildings = gmsBuildingDict.reduce(function (res, obj) {

			if (obj.resources !== undefined) {
				let count = typeof obj.count === 'undefined' ? 1 : obj.count;

				if (!(obj.name in res)) {
					res.__array.push(res[obj.name] = obj);
					res[obj.name].count = count;
				}
				else {
					res[obj.name].resources.totalgoods += obj.resources.totalgoods;
					res[obj.name].count += count;
				}

			}
			return res;
		}, { __array: [] }).__array.sort(function (a, b) {
			return a.name.localeCompare(b.name);
		});

		let guildPowerBuildings = gmsBuildingDict.reduce(function (res, obj) {

			if (obj.power !== undefined) {
				let count = typeof obj.count === 'undefined' ? 1 : obj.count;

				if (!(obj.name in res)) {
					res.__array.push(res[obj.name] = obj);
					res[obj.name].count = count;
				}
				else {
					res[obj.name].power.value += obj.power.value;
					res[obj.name].count += count;
				}
			}
			return res;
		}, { __array: [] }).__array.sort(function (a, b) {
			return a.name.localeCompare(b.name);
		});

		d.push(`<div class="detail-wrapper buildinglist grouped show">`);

		if (guildGoodsBuildings.length) {
			d.push(`<div class="detail-item guildgoods"><table class="foe-table copyable sticky"><thead><tr><th colspan="3"><i>${FH.t('Boxes.GuildMemberStat.GuildGoods')}</i></th></tr></thead><tbody>`);

			guildGoodsBuildings.forEach(plbuilding => {
				let countBuilding = typeof plbuilding.count != 'undefined' ? plbuilding.count : 1;
				let goodCount = (plbuilding.resources && plbuilding.resources.totalgoods) ? plbuilding.resources.totalgoods : 0;
				totalGoods += goodCount;
				d.push(`<tr><td class="text-right">${countBuilding} x</td><td>${plbuilding.name}</td><td class="text-right">${FH.HTML.Format(goodCount)}</td></tr>`);
			});

			d.push(`<tr><td></td><td class="text-bright">${FH.t('Boxes.GuildMemberStat.TotalGuildGoods')}</td><td class="text-right text-bright">${FH.HTML.Format(totalGoods)}</td></tr>`);
			d.push(`</tbody></table></div>`);
		}

		if (guildPowerBuildings.length) {
			d.push(`<div class="detail-item guildgoods"><table class="foe-table copyable sticky"><thead><tr><th colspan="3"><i>${FH.t('Boxes.GuildMemberStat.GuildPower')}</i></th></tr></thead><tbody>`);

			guildPowerBuildings.forEach(plbuilding => {
				let countBuilding = typeof plbuilding.count != 'undefined' ? plbuilding.count : 1;
				let powerCount = (plbuilding.power && plbuilding.power.value) ? plbuilding.power.value : 0;
				totalPower += powerCount;
				d.push(`<tr><td class="text-right">${countBuilding} x</td><td>${plbuilding.name}</td><td class="text-right">${FH.HTML.Format(powerCount)}</td></tr>`);
			});

			d.push(`<tr><td></td><td class="text-bright">${FH.t('Boxes.GuildMemberStat.TotalGuildPower')}</td><td class="text-right text-bright">${FH.HTML.Format(totalPower)}</td></tr>`);
			d.push(`</tbody></table></div>`);
		}

		d.push(`</div>`);

		d.push(`<div class="detail-wrapper buildinglist detail hide">`);
		d.push(`<div class="detail-item guildbuildings"><table id="guildbuildingslist" class="foe-table"><thead class="sticky"><tr class="sorter-header">` +
			`<th class="is-number" data-type="gms-gbl">#</th>` +
			`<th class="case-sensitive" data-type="gms-gbl">${FH.t('Boxes.GuildMemberStat.GuildBuildings')}</th>` +
			`<th class="is-number text-center" data-type="gms-gbl">${FH.t('Boxes.GuildMemberStat.Level')}</th>` +
			`<th class="case-sensitive" data-type="gms-gbl">${FH.t('Boxes.GuildMemberStat.Member')}</th>` +
			`<th class="is-number" data-type="gms-gbl">${FH.t('Boxes.GuildMemberStat.Eras')}</th>` +
			`<th class="is-number text-center" data-type="gms-gbl">${FH.t('Boxes.GuildMemberStat.GuildGoods')}</th>` +
			`<th class="is-number text-center" data-type="gms-gbl">${FH.t('Boxes.GuildMemberStat.GuildPower')}</th>` +
			`</tr></thead><tbody class="gms-gbl copyable">`);

		let bCounter = 1;

		allGuildBuildings.forEach(plbuilding => {

			let goodCount = (plbuilding.resources && plbuilding.resources.totalgoods) ? plbuilding.resources.totalgoods : 0;
			let powerCount = (plbuilding.power && plbuilding.power.value) ? plbuilding.power.value : 0;
			let Entity = FH.Main.CityEntities[plbuilding.entity_id];
			let level = Entity && Entity['type'] === 'greatbuilding' && plbuilding.level !== null && plbuilding.level !== undefined ? plbuilding.level : 0;
			let goodslist = '';

			if (plbuilding.resources && plbuilding.resources.goods && plbuilding.resources.goods !== null) {
				goodslist = plbuilding.resources.goods.map(good => {
					return `<span title="${good.value} x ${FH.Goods.Data[good.good_id]['name']}" class="goods-sprite sprite-35 ${good.good_id}"></span> `;
				}).join('');

			}

			ExportContent.push([plbuilding.name, (plbuilding.level !== null ? plbuilding.level : ''), Technologies.Eras[plbuilding.era], FH.t('Eras.' + Technologies.Eras[plbuilding.era]), plbuilding.member, (plbuilding.power !== undefined ? plbuilding.power.value : 0), (plbuilding.resources !== undefined ? plbuilding.resources.totalgoods : 0)]);

			d.push(`<tr${plbuilding.gbid === undefined ? ` class="outdated" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GuildBuildingNotification'))}"` : ''}">` +
				`<td class="is-number" data-number="${bCounter}">${bCounter++}</td>` +
				`<td class="case-sensitive" data-text="${FH.helper.str.cleanup(plbuilding.name)}">${plbuilding.name}</td>` +
				`<td class="is-number text-center" data-number="${level}">${FH.HTML.Format(level)}</td>` +
				`<td class="case-sensitive" data-text="${FH.helper.str.cleanup(plbuilding.member)}">${FH.Main.GetPlayerLink(plbuilding.player_id, plbuilding.member)}</td>` +
				`<td class="is-number" data-number="${Technologies.Eras[plbuilding.era]}">${plbuilding.era !== undefined ? FH.t('Eras.' + Technologies.Eras[plbuilding.era]) : '-'}</td>` +
				`<td class="is-number text-center gms-tooltip" data-number="${goodCount}" title="${FH.HTML.Tooltip(goodslist !== '' ? `<span class="goods-count">${goodCount / 5}x</span>${goodslist}` : '')}">${FH.HTML.Format(goodCount)}</td>` +
				`<td class="is-number text-center" data-number="${powerCount}">${FH.HTML.Format(powerCount)}</td></tr>`);
		});

		d.push(`</tbody></table></div></div>`);

		$('#gmsContentWrapper').html(d.join('')).promise().done(function () {

			$('#guildbuildingslist').tableSorter();

			$('#guildbuildingslist .gms-tooltip').tooltip({
				html: true,
				container: '#GuildMemberStatBody'
			});

			FH.helper.preloader.hide("#GuildMemberStat");

			$('#gmsContentWrapper #toggleBuildingView').on('click', function () {
				$('#gmsContentWrapper .buildinglist').toggleClass('hide show');
			});
		});
	},


	ShowGuildGoods: async () => {

		FH.helper.preloader.show("#GuildMemberStat");
		GuildMemberStat.InitSettings();
		GuildMemberStat.CurrentStatGroup = 'GuildGoods';

		let d = [];
		let ErasGuildGoods = await GuildMemberStat.GetGuildMemberBuildings('guildbuildings');
		let TreasuryGoodsData = GuildMemberStat.TreasuryGoodsData;
		let ExportContent = GuildMemberStat.ExportData = [];

		ErasGuildGoods = ErasGuildGoods.reduce(function (res, obj) {

			if (obj.era !== undefined && obj.resources !== undefined && obj.resources.goods !== undefined && obj.resources.goods !== null) {
				obj.resources.goods.forEach(good => {
					let GoodData = FH.Goods.Data[good.good_id];
					let eraId = Technologies.Eras[GoodData?.era] ?? Technologies.Eras[obj['era']];

					if (!(eraId in res))
						res[eraId] = {};

					if (!(good.good_id in res[eraId]))
						res[eraId][good.good_id] = { good: good.good_id, name: GoodData?.name ?? good.good_id, value: 0 };

					res[eraId][good.good_id].value += good.value;
				});
			}
			return res;

		}, {});

		// add notification for how to update guild building statisitc and Treasury Goods List
		d.push(`<div class="view_notification">1. ${FH.t('Boxes.GuildMemberStat.GuildBuildingNotification')}<br />2. ${FH.t('Boxes.GuildMemberStat.GuildTreasuryNotification')}</div>`);

		if (ErasGuildGoods === null) {
			$("#gmsContentWrapper").html(d.join(''));
			FH.helper.preloader.hide("#GuildMemberStat");
			return;
		}

		d.push(`<table id="TreasuryGoodsTable" class="foe-table"><thead class="sticky"><tr><th>${FH.t('Boxes.GuildMemberStat.Eras')}</th><th> ${FH.t('Boxes.GuildMemberStat.ProducedTreasuryGoods')}</th><th> ${FH.t('Boxes.GuildMemberStat.TreasuryGoods')}</th></thead><tbody>`);

		ExportContent.push(['eraID', 'era', 'good', 'produceable', 'instock']);

		let GuildMembers = await GuildMemberStat.db.player.where({ deleted: 0 }).reverse().sortBy('score');

		let EraGroup = GuildMemberStat.EraGroup = GuildMembers.reduce((res, obj) => {
			let eraId = Technologies.Eras[obj['era']];
			if (!(eraId in res)) {
				res[eraId] = { eraId: eraId, era: obj['era'], score: 0 };
				res[eraId]['members'] = [];
			}
			res[eraId]['members'].push(
				obj
			);
			res[eraId].score += obj.score;

			return res;
		}, []);

		for (let eraId = Technologies.Eras.IronAge; eraId < Technologies.Eras.NextEra; eraId++) {
			if (FH.Goods.List.length < 5 * (eraId - 1)) break; // Era does not exist yet

			if (Technologies.EraNames[eraId] === undefined) continue;

			let currentEra = FH.t('Eras.' + eraId);
			let exportGood = {};

			let countEra = typeof EraGroup[eraId]?.members?.length != 'undefined' ? EraGroup[eraId]?.members?.length : 0;


			d.push(`<tr><td>${FH.t('Eras.' + eraId)}<br>(${countEra} ${FH.t('Boxes.GuildMemberStat.GuildMembers')})</td>`);

			// Goods from Guild Building productions
			if (ErasGuildGoods[eraId] !== undefined) {
				let DailyGuildGoods = ErasGuildGoods[eraId];

				d.push(`<td class="detail dark">`);
				d.push(`<div class="detail-item"><table class="foe-table copyable">`);
				d.push(`<tbody>`);

				for (let i in DailyGuildGoods) {
					if (DailyGuildGoods.hasOwnProperty(i)) {
						if (exportGood[DailyGuildGoods[i].good] === undefined)
							exportGood[DailyGuildGoods[i].good] = { eraId: eraId, era: currentEra, good: DailyGuildGoods[i].name, produceable: 0, instock: 0 };

						d.push(`<tr><td class="goods-image"><span class="goods-sprite sprite-35 ${i}"></span></td><td>${DailyGuildGoods[i].name}</td><td class="text-right">${FH.HTML.Format(DailyGuildGoods[i].value)}</td></tr>`);
						exportGood[DailyGuildGoods[i].good].produceable = DailyGuildGoods[i].value;
					}
				}
				d.push(`</tbody></table></div>`);
				d.push(`</td>`);
			}
			else {
				d.push(`<td class="detail text-center dark gms-tooltip" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GuildBuildingNotification'))}">-</td>`);
			}

			// In stock guild good for the era
			if (TreasuryGoodsData !== undefined && TreasuryGoodsData !== null && typeof TreasuryGoodsData[Technologies.EraNames[eraId]] !== 'undefined') {
				let EraTreasuryGoods = TreasuryGoodsData[Technologies.EraNames[eraId]].sort(function (a, b) { return a.good.localeCompare(b.good) });
				d.push(`<td class="detail">`);

				d.push(`<div class="detail-item"><table class="foe-table copyable">`);
				d.push(`<tbody>`);

				EraTreasuryGoods.forEach(good => {

					if (exportGood[good.good] === undefined)
						exportGood[good.good] = { eraId: eraId, era: currentEra, good: good.name, produceable: 0, instock: 0 };

					d.push(`<tr><td class="goods-image"><span class="goods-sprite sprite-35 ${good.good}"></span></td><td>${good.name}</td><td class="text-right">${FH.HTML.Format(good.value)}</td></tr>`);
					exportGood[good.good].instock = good.value;
				});

				d.push(`</tbody></table></div>`);
				d.push(`</td>`);

			}
			else {
				d.push(`<td class="detail text-center gms-tooltip" ${TreasuryGoodsData === null ? `title="${FH.HTML.Tooltip(FH.t('Boxes.GuildMemberStat.GuildTreasuryNotification'))}"` : ''}>-</td>`);
			}

			d.push(`</td></tr>`);

			Object.values(exportGood).forEach(el => {
				if (el !== null)
				{
					ExportContent.push(Object.values(el));
				}
			});

		};

		d.push(`</tbody></table>`);

		$('#gmsContentWrapper').html(d.join('')).promise().done(function () {

			$('#TreasuryGoodsTable .gms-tooltip').tooltip({
				html: true,
				container: '#GuildMemberStatBody'
			});

			FH.helper.preloader.hide("#GuildMemberStat");
		});
	},


	ShowGreatBuildings: async () => {
		FH.helper.preloader.show("#GuildMemberStat");
		GuildMemberStat.InitSettings();
		GuildMemberStat.CurrentStatGroup = 'GreatBuildings';

		let d = [];

		let GreatBuildings = await GuildMemberStat.GetGuildMemberBuildings('greatbuildings');
		let allMemberIds = Object.keys(GuildMemberStat.MemberDict);

		d.push(`<div class="view_notification">${FH.t('Boxes.GuildMemberStat.GuildBuildingNotification')} <button style="float:right" id="toggleGreatBuildingView" class="btn">${FH.t('Boxes.GuildMemberStat.ChangeView')}</button></div>`);

		if (GreatBuildings === null) {
			$("#gmsContentWrapper").html(d.join(''));
			FH.helper.preloader.hide("#GuildMemberStat");
			return;
		}

		let GreatBuildingsDetail = $.extend(true, [], GreatBuildings);
		let exportData = GuildMemberStat.ExportData = [];

		exportData.push(['gbname', 'city_entity_id', 'member', 'level', 'max_level', 'invested_forge_points', 'forge_points_for_level_up']);

		let GBOverview = GreatBuildings.reduce(function (res, obj) {

			obj.invested_forge_points = obj.invested_forge_points ? obj.invested_forge_points : 0

			exportData.push([obj.name, obj.cityentity_id, obj.member, obj.level, obj.max_level, obj.invested_forge_points, obj.forge_points_for_level_up]);

			let d = {
				cityentity_id: obj.cityentity_id,
				name: obj.name
			}

			if (!(obj.cityentity_id in res)) {
				res.__array.push(res[obj.cityentity_id] = d);
				res[obj.cityentity_id].count = 1;
				res[obj.cityentity_id].max_level = obj.level;
				res[obj.cityentity_id].min_level = obj.level;
				res[obj.cityentity_id].player = [{
					player_id: obj.player_id,
					member: obj.member,
					fplevelup: obj.max_level > obj.level ? obj.forge_points_for_level_up : 0,
					investedfp: obj.invested_forge_points,
					level: obj.level,
					max_level: obj.max_level
				}];
				res[obj.cityentity_id].NoGbMember = allMemberIds.filter(function (value) {
					return value != obj.player_id;
				});
			}
			else {
				res[obj.cityentity_id] = Object.assign(res[obj.cityentity_id], d);
				res[obj.cityentity_id].count += 1;
				res[obj.cityentity_id].max_level = res[obj.cityentity_id].max_level < obj.level ? obj.level : res[obj.cityentity_id].max_level;
				res[obj.cityentity_id].min_level = res[obj.cityentity_id].min_level > obj.level ? obj.level : res[obj.cityentity_id].min_level;
				res[obj.cityentity_id].player.push({
					player_id: obj.player_id,
					member: obj.member,
					fplevelup: obj.max_level > obj.level ? obj.forge_points_for_level_up : 0,
					investedfp: obj.invested_forge_points,
					level: obj.level,
					max_level: obj.max_level
				});
				res[obj.cityentity_id].NoGbMember = res[obj.cityentity_id].NoGbMember.filter(function (value) {
					return value != obj.player_id;
				});
			}

			return res;
		}, { __array: [] }).__array.sort(function (a, b) {
			return a.name.localeCompare(b.name);
		});

		d.push(`<div class="detail-wrapper greatbuildinglist grouped show">`);
		d.push(`<table id="gblist" class="foe-table"><thead class="sticky"><tr class="sorter-header">` +
			`<th class="case-sensitive" data-type="gms-greatbl">${FH.t('Boxes.GuildMemberStat.GreatBuildings')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl">${FH.t('Boxes.GuildMemberStat.Available')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl">${FH.t('Boxes.GuildMemberStat.MinLevel')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl">${FH.t('Boxes.GuildMemberStat.MaxLevel')}</th>` +
			`<th></th></tr></thead><tbody class="gms-greatbl">`);

		for (let x = 0; x < GBOverview.length; x++) {
			const building = GBOverview[x];
			d.push(`<tr class="hasdetail" id="gms_${x}" data-id="${x}">` +
				`<td class="case-sensitive" data-text="${FH.helper.str.cleanup(building.name)}">${building.name}</td>` +
				`<td class="text-center" data-number="${building.count}">${building.count}</td>` +
				`<td class="text-center" data-number="${building.min_level}">${building.min_level}</td>` +
				`<td class="text-center" data-number="${building.max_level}">${building.max_level}</td>` +
				`<td></td></tr>`);
		}

		d.push(`</tbody></table>`);
		d.push(`</div>`);

		d.push(`<div class="detail-wrapper greatbuildinglist detail hide">`);
		d.push(`<table id="gblist_detail" class="foe-table"><thead class="sticky"><tr class="sorter-header">` +
			`<th class="case-sensitive" data-type="gms-greatbl-detail">${FH.t('Boxes.GuildMemberStat.GreatBuildings')}</th>` +
			`<th class="case-sensitive" data-type="gms-greatbl-detail">${FH.t('Boxes.GuildMemberStat.Member')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl-detail">${FH.t('Boxes.GuildMemberStat.Level')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl-detail">${FH.t('Boxes.GuildMemberStat.UnlockedLevel')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl-detail">${FH.t('Boxes.GuildMemberStat.FpInvested')}</th>` +
			`<th class="is-number text-center" data-type="gms-greatbl-detail">${FH.t('Boxes.GuildMemberStat.FpForLevelUp')}</th>` +
			`<th></th></tr></thead><tbody class="gms-greatbl-detail">`);

		GreatBuildingsDetail = GreatBuildingsDetail.sort(function (a, b) {
			return a.name.localeCompare(b.name) || (a.level - b.level);
		});

		for (let x = 0; x < GreatBuildingsDetail.length; x++) {
			const dbuilding = GreatBuildingsDetail[x];
			let invested_forge_points = dbuilding.invested_forge_points ? dbuilding.invested_forge_points : 0;
			let forge_points_for_level_up = dbuilding.max_level > dbuilding.level ? dbuilding.forge_points_for_level_up : 0
			let investable = dbuilding.max_level > dbuilding.level ? true : false;

			d.push(`<tr id="gms_detail_${x}" data-id="${x}">` +
				`<td class="case-sensitive ascending" data-text="${FH.helper.str.cleanup(dbuilding.name)}">${dbuilding.name}</td>` +
				`<td class="case-sensitive" data-text="${FH.helper.str.cleanup(dbuilding.member)}">${FH.Main.GetPlayerLink(dbuilding.player_id, dbuilding.member)}</td>` +
				`<td class="text-center" data-number="${dbuilding.level}">${dbuilding.level}</td>` +
				`<td class="text-center" data-number="${dbuilding.max_level}">${dbuilding.max_level}</td>` +
				`<td class="text-center" data-number="${invested_forge_points}">${investable ? invested_forge_points : '-'}</td>` +
				`<td class="text-center" data-number="${forge_points_for_level_up - invested_forge_points}">${FH.HTML.Format(forge_points_for_level_up - invested_forge_points)}</td>` +
				`<td></td></tr>`);
		}

		d.push(`</tbody></table>`);
		d.push(`</div>`);

		$('#gmsContentWrapper').html(d.join('')).promise().done(function () {

			$('#gblist,#gblist_detail').tableSorter();
			$('#gms-filter-input').show();
			$('#gms-filter-input').off().on('keyup', function () {
				if ($('.greatbuildinglist.grouped').hasClass("show"))
					GuildMemberStat.filterTable('gms-filter-input', 'gblist');
				else if ($('.greatbuildinglist.detail').hasClass("show"))
					GuildMemberStat.filterTable('gms-filter-input', 'gblist_detail');
			});

			$('#gmsContentWrapper #toggleGreatBuildingView').on('click', function () {
				$('#gmsContentWrapper .greatbuildinglist').toggleClass('hide show').promise().done(function () {

					if ($('#gms-filter-input').is(":visible") && $('#gms-filter-input').val() !== '') {
						if ($('.greatbuildinglist.grouped').hasClass("show"))
							GuildMemberStat.filterTable('gms-filter-input', 'gblist');
						else if ($('.greatbuildinglist.detail').hasClass("show"))
							GuildMemberStat.filterTable('gms-filter-input', 'gblist_detail');
					}
				});
			});

			FH.helper.preloader.hide("#GuildMemberStat");

			$('#gblist > tbody tr.hasdetail').off().on('click', function () {

				if ($(this).next("tr.detailview").length) {
					$(this).next("tr.detailview").remove();
					$(this).removeClass('open');
				}
				else {
					let id = $(this).attr("data-id");
					let d = [];
					if (!$(this).hasClass("hasdetail") || !GBOverview || !GBOverview[id] || !GBOverview[id]['player'])
						return;

					d.push('<tr class="detailview dark-bg"><td colspan="' + $(this).find("td").length + '"><div class="detail-wrapper">');
					$(this).addClass('open');

					const player = GBOverview[id]['player'].sort(function (a, b) { return a.level - b.level });
					let NoGbMember = GBOverview[id]['NoGbMember'];

					d.push(`<div class="detail-item gb_player"><div>` +
						`<table id="gb_detail_${id}" class="foe-table sortable-table"><thead class="sticky"><tr class="sorter-header subsort">` +
						`<th class="case-sensitive" data-type="gms-dgb${id}">${FH.t('Boxes.GuildMemberStat.Member')}</th>` +
						`<th class="is-number text-center" data-type="gms-dgb${id}">${FH.t('Boxes.GuildMemberStat.Level')}</th>` +
						`<th class="is-number text-center" data-type="gms-dgb${id}">${FH.t('Boxes.GuildMemberStat.UnlockedLevel')}</th>` +
						`<th class="is-number text-center" data-type="gms-dgb${id}">${FH.t('Boxes.GuildMemberStat.FpInvested')}</th>` +
						`<th class="is-number text-center" data-type="gms-dgb${id}">${FH.t('Boxes.GuildMemberStat.FpForLevelUp')}</th>` +
						`</tr></thead><tbody class="gms-dgb${id}">`);

					for (let i in player) {
						if (!player.hasOwnProperty(i)) continue;

						d.push(`<tr><td data-text="${FH.helper.str.cleanup(player[i].member)}">${FH.Main.GetPlayerLink(player[i].player_id, player[i].member)}</td>` +
							`<td class="text-center" data-number="${player[i].level}">${player[i].level}</td>` +
							`<td class="text-center" data-number="${player[i].max_level}">${player[i].max_level}</td>` +
							`<td class="text-center" data-number="${player[i].investedfp}">${player[i].fplevelup !== 0 ? player[i].investedfp : '-'}</td>` +
							`<td class="text-center" data-number="${player[i].fplevelup - player[i].investedfp}">${FH.HTML.Format(player[i].fplevelup - player[i].investedfp)}</td>` +
							`</tr>`);
					}
					d.push('</tbody></table>');

					// Show guild member without this great building
					if (NoGbMember !== undefined && NoGbMember.length) {
						NoGbMember = NoGbMember.filter(member => { return !GuildMemberStat.MemberDict[member].deleted });
						NoGbMember = NoGbMember.sort(function (a, b) { return GuildMemberStat.MemberDict[a].name.localeCompare(GuildMemberStat.MemberDict[b].name) });

						d.push(`<div class="no_gb_member copyable"><span class="text-bright"><i>${FH.helper.str.Replacer(FH.t('Boxes.GuildMemberStat.MemberWithoutGB'), { 'greatbuilding': GBOverview[id]['name'] })}</i>: </span>`);
						for (let i = 0; i < NoGbMember.length; i++)
						{
							d.push(FH.Main.GetPlayerLink(NoGbMember[i], GuildMemberStat.MemberDict[NoGbMember[i]].name));
							if (i < NoGbMember.length - 1) d.push(', ');
						}
						d.push(`</div>`);
					}

					d.push('</div></div>');

					$(d.join('')).insertAfter($('#gms_' + id));
				}
			});
		});

	},


	GetGuildMemberBuildings: async (type) => {
		let GuildMembers = await GuildMemberStat.db.player.where({ deleted: 0 }).toArray();
		let gmsBuildingDict = [];
		type = type ? type : 'guildbuildings';

		for (let x = 0; x < GuildMembers.length; x++) {
			const member = GuildMembers[x];
			let memberInfo = { member: member.name, player_id: member.player_id }
			let b = undefined;

			switch (type) {
				case 'guildbuildings':
					b = typeof member['guildbuildings'] !== 'undefined' ? member['guildbuildings']['buildings'] : undefined;
					break;
				case 'greatbuildings':
					b = typeof member['greatbuildings'] !== 'undefined' ? member['greatbuildings'] : undefined;
					break;
			}

			if (b) {
				for (let i = 0; i < b.length; i++) {
					b[i] = Object.assign(b[i], memberInfo);
				}

				gmsBuildingDict.push(...b);
			}
		}

		return gmsBuildingDict;
	},


	DeletePlayerDetail: async (delObj) => {

		if (delObj === undefined || delObj === null)
			return;

		let player_id = delObj.player_id,
			content = delObj.content,
			data = delObj.data;

		switch (content) {
			case 'activity':
				await GuildMemberStat.db.activity.where('player_id').equals(player_id).modify(x => {
					x.warnings = x.warnings.filter(el => {
						return !(el.activity === data.activity && +moment(el.date) === +moment(data.date))
					});
				});

				break;
			case 'gex':
				await GuildMemberStat.db.gex.where({ player_id: player_id, gexweek: data.gexweek }).delete();
				break;
			case 'gbg':
				await GuildMemberStat.db.gbg.where({ player_id: player_id, gbgid: data.gbgid }).delete();
				break;

		}
	},


	InitSettings: () => {

		let Settings = JSON.parse(FH.Storage.getItem('GuildMemberStatSettings'));
		let TreasuryGoods = JSON.parse(FH.Storage.getItem('GuildMemberStatTreasuryGoods'));

		if (!Settings)
			return;

		GuildMemberStat.Settings.lastupdate = (Settings.lastupdate !== undefined) ? Settings.lastupdate : 0;
		GuildMemberStat.Settings.showDeletedMembers = (Settings.showDeletedMembers !== undefined) ? Settings.showDeletedMembers : GuildMemberStat.Settings.showDeletedMembers;
		GuildMemberStat.Settings.autoStartOnUpdate = (Settings.autoStartOnUpdate !== undefined) ? Settings.autoStartOnUpdate : GuildMemberStat.Settings.autoStartOnUpdate;
		GuildMemberStat.Settings.showSearchbar = (Settings.showSearchbar !== undefined) ? Settings.showSearchbar : GuildMemberStat.Settings.showSearchbar;
		GuildMemberStat.Settings.showBattlesWon = (Settings.showBattlesWon !== undefined) ? Settings.showBattlesWon : GuildMemberStat.Settings.showBattlesWon;
		GuildMemberStat.Settings.gexgbgDateFormat = (Settings.gexgbgDateFormat !== undefined) ? Settings.gexgbgDateFormat : GuildMemberStat.Settings.gexgbgDateFormat;
		GuildMemberStat.Settings.showZeroValues = (Settings.showZeroValues !== undefined) ? Settings.showZeroValues : GuildMemberStat.Settings.showZeroValues;
		GuildMemberStat.Settings.hideMessages = (Settings.hideMessages !== undefined) ? Settings.hideMessages : GuildMemberStat.Settings.hideMessages;
		GuildMemberStat.Settings.resultMode = (Settings.resultMode !== undefined) ? Settings.resultMode : GuildMemberStat.Settings.resultMode;
		GuildMemberStat.TreasuryGoodsData = (TreasuryGoods !== undefined) ? TreasuryGoods : {};

	},


	GuildMemberStatSettings: () => {
		let c = [];
		let Settings = GuildMemberStat.Settings;

		c.push(`<p><input id="gmsAutoStartOnUpdate" name="autostartonupdate" value="1" type="checkbox" ${(Settings.autoStartOnUpdate === 1) ? ' checked="checked"' : ''} /> <label for="gmsAutoStartOnUpdate">${FH.t('Boxes.GuildMemberStat.AutoStartOnUpdate')}</label></p>
		<p><input id="gmsShowSearchbar" name="showsearchbar" value="1" type="checkbox" ${(Settings.showSearchbar === 1) ? ' checked="checked"' : ''} /> <label for="gmsShowSearchbar">${FH.t('Boxes.GuildMemberStat.ShowSearchbar')}</label></p>
		<hr>
		<p><span class="settingtitle">${FH.t('Boxes.GuildMemberStat.GuildMembers')}</span><input id="gmsShowDeletedMembers" name="showdeletedmembers" value="1" type="checkbox" ${(Settings.showDeletedMembers === 1) ? ' checked="checked"' : ''} /> <label for="gmsShowDeletedMembers">${FH.t('Boxes.GuildMemberStat.ShowDeletedMembers')}</label></p>
		<p><input id="gmsShowBattlesWon" name="showbattleswon" value="1" type="checkbox" ${(Settings.showBattlesWon === 1) ? ' checked="checked"' : ''} /> <label for="gmsShowBattlesWon">${FH.t('Boxes.GuildMemberStat.ShowBattlesWon')}</label></p>
		<p><input id="gmsShowZeroValues" name="showzerovalues" value="1" type="checkbox" ${(Settings.showZeroValues === 1) ? ' checked="checked"' : ''} /> <label for="gmsShowZeroValues">${FH.t('Boxes.GuildMemberStat.ShowZeroValues')}</label></p>
		<p><input id="gmsHideMessages" name="hidemessages" value="1" type="checkbox" ${(Settings.hideMessages === 1) ? ' checked="checked"' : ''} /> <label for="gmsHideMessages">${FH.t('Boxes.GuildMemberStat.HideMessages')}</label></p>
		<p>${FH.t('Boxes.GuildMemberStat.ResultMode')} 
			<select id="gmsResultMode" name="resultmode">
			<option value="last" ${Settings.resultMode === 'last' ? ' selected="selected"' : ''}>${FH.t('Boxes.GuildMemberStat.ResultModeLast')}</option>
			<option value="average" ${Settings.resultMode === 'average' ? ' selected="selected"' : ''}>${FH.t('Boxes.GuildMemberStat.ResultModeAverage')}</option>
		</select></p>`);
		c.push(`<p>${FH.t('Boxes.GuildMemberStat.GexGbgDateFormat')} 
			<select id="gmsGexGbgDateFormat" name="gexgbgdateformat">
			<option value="week" ${Settings.gexgbgDateFormat === 'week' ? ' selected="selected"' : ''}>${FH.t('Boxes.GuildMemberStat.CalendarWeek')}</option>
			<option value="date" ${Settings.gexgbgDateFormat === 'date' ? ' selected="selected"' : ''}>${FH.t('Boxes.GuildMemberStat.StartDate')}</option>
			<option value="enddate" ${Settings.gexgbgDateFormat === 'enddate' ? ' selected="selected"' : ''}>${FH.t('Boxes.GuildMemberStat.EndDate')}</option>
		</select></p>
		<p>${FH.t('Boxes.GuildMemberStat.ResetMessageCounter')}
			<select id="gmsResetMessageCounter" name="resetmessagecounter">
			<option value="0">${FH.t('Boxes.GuildMemberStat.ConfirmNo')}</option>
			<option value="reset">${FH.t('Boxes.GuildMemberStat.ConfirmYes')}</option>
		</select></p>
		<hr><button id="save-GuildMemberStat-settings" class="btn saveSettings" onclick="GuildMemberStat.SettingsSaveValues()">${FH.t('Boxes.Investment.Overview.SettingsSave')}</button>
		<hr>
		<p>${FH.t('Boxes.General.Export')}: <button class="btn" onclick="GuildMemberStat.ExportContent('${GuildMemberStat.CurrentStatGroup}','csv')" title="${FH.HTML.Tooltip(FH.t('Boxes.General.ExportCSV'))}">CSV</button>
		<button class="btn" onclick="GuildMemberStat.ExportContent('${GuildMemberStat.CurrentStatGroup}','json')" title="${FH.HTML.Tooltip(FH.t('Boxes.General.ExportJSON'))}">JSON</button></p>`);

		$('#GuildMemberStatSettingsBox').html(c.join(''));
	},


	SettingsSaveValues: async () => {

		let resetMessageCounter = $('#gmsResetMessageCounter').val();

		GuildMemberStat.Settings.showDeletedMembers = $("#gmsShowDeletedMembers").is(':checked') ? 1 : 0;
		GuildMemberStat.Settings.autoStartOnUpdate = $("#gmsAutoStartOnUpdate").is(':checked') ? 1 : 0;
		GuildMemberStat.Settings.showSearchbar = $("#gmsShowSearchbar").is(':checked') ? 1 : 0;
		GuildMemberStat.Settings.showBattlesWon = $("#gmsShowBattlesWon").is(':checked') ? 1 : 0;
		GuildMemberStat.Settings.showZeroValues = $("#gmsShowZeroValues").is(':checked') ? 1 : 0;
		GuildMemberStat.Settings.gexgbgDateFormat = $('#gmsGexGbgDateFormat').val() || 'week';
		GuildMemberStat.Settings.hideMessages = $("#gmsHideMessages").is(':checked') ? 1 : 0;
		GuildMemberStat.Settings.resultMode = $('#gmsResultMode').val() || 'last';

		FH.Storage.setItem('GuildMemberStatSettings', JSON.stringify(GuildMemberStat.Settings));

		if (resetMessageCounter === 'reset') {
			await GuildMemberStat.ResetMessageCounter();
		}

		$(`#GuildMemberStatSettingsBox`).fadeToggle('fast', function () {
			$(this).remove();

			if (GuildMemberStat.CurrentStatGroup === 'Member') 
				GuildMemberStat.Show();
		});
	},


	setEraGoods: (d) => {

		GuildMemberStat.TreasuryGoodsData = {};
		let eraGoodsTotals = {};

		for (let i in d) {
			if (d.hasOwnProperty(i)) {
				let era = FH.Goods.Data[i]['era'];
				let name = FH.Goods.Data[i]['name'];

				if (!(era in GuildMemberStat.TreasuryGoodsData)) {
					GuildMemberStat.TreasuryGoodsData[era] = [];
					eraGoodsTotals[era] = 0;
				}

				GuildMemberStat.TreasuryGoodsData[era].push({ good: i, name: name, value: d[i] });
				eraGoodsTotals[era] += d[i];
			}
		}

		GuildMemberStat.TreasuryGoodsData.updated = +FH.Main.getCurrentDate();
		GuildMemberStat.TreasuryGoodsData.totals = eraGoodsTotals;

		FH.Storage.setItem('GuildMemberStatTreasuryGoods', JSON.stringify(GuildMemberStat.TreasuryGoodsData));

		if ($('#GuildMemberStatBody').length) {
			switch (GuildMemberStat.CurrentStatGroup) {
				case 'GuildGoods':
					GuildMemberStat.ShowGuildGoods();
					break;
				case 'Eras':
					GuildMemberStat.ShowGuildEras();
					break;
			}
		}

	},


	// helper functions
	uniq_array: (a) => {

		let seen = {};
		return a.filter(function (item) {
			return seen.hasOwnProperty(item) ? false : (seen[item] = true);
		});
	},


	remove_key_from_array: (arr, value) => {

		return arr.filter(function (ele) {
			return ele !== value;
		});
	},


	ExportContent: (filename, type) => {

		let content = GuildMemberStat.ExportData;
		let FileContent = '';

		for (let i = 0; i < content.length; i++) {
			let value = content[i];

			for (let j = 0; j < value.length; j++) {
				let innerValue = value[j] === null || value[j] === undefined ? '' : value[j].toString();
				let result = innerValue.replace(/"/g, '""');
				if (result.search(/("|,|\n)/g) >= 0)
					result = '"' + result + '"';
				if (j > 0)
					FileContent += ';';
				FileContent += result;
			}

			FileContent += '\r\n';
		}
		let BOM = "\uFEFF";

		if (type === 'json') {
			FileContent = GuildMemberStat.CsvToJson(FileContent);
		}

		let Blob1 = new Blob([BOM + FileContent], { type: "application/octet-binary;charset=ANSI" });
		FH.Main.ExportFile(Blob1, filename + '-' + moment().format('YYYY-MM-DD') + '.' + type);

		$(`#GuildMemberStatSettingsBox`).fadeToggle('fast', function () {
			$(this).remove();
		});
	},


	CsvToJson: (csv) => {

		let lines = csv.split("\r\n");
		let result = [];
		let headers = lines[0].split(";");

		for (let i = 1; i < lines.length - 1; i++) {
			let obj = {};
			let currentline = lines[i].split(";");

			for (let j = 0; j < headers.length; j++)
			{
				obj[headers[j]] = currentline[j];
			}

			result.push(obj);
		}

		return JSON.stringify(result);
	},


	filterTable: (i, t) => {
		let input, filter, table, tr, td, cell;

		input = document.getElementById(i);
		filter = input.value.toUpperCase();
		table = document.getElementById(t);
		tr = table.getElementsByTagName("tr");

		if (input.value.length > 0)
			input.classList.add("highlight");
		else
			input.classList.remove("highlight");

		for (i = 1; i < tr.length; i++) {
			tr[i].style.display = "none";

			td = tr[i].getElementsByTagName("td");
			for (let j = 0; j < td.length; j++) {
				cell = tr[i].getElementsByTagName("td")[j];
				if (cell) {
					if (cell.innerHTML.toUpperCase().indexOf(filter) > -1) {
						tr[i].style.display = "";
						break;
					}
				}
			}
		}
	}
}