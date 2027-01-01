/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
 */

// Market
FH.proxy.addHandler('TradeService', 'getTradeOffers', (data, postData) => {
    let requestMethod = postData[0]['requestMethod'];

    if (requestMethod === 'getTradeOffers' || requestMethod === 'acceptOfferById') {
        Market.Trades = data.responseData;

        if ($('#market-Btn').hasClass('hud-btn-red')) {
            $('#market-Btn').removeClass('hud-btn-red');
            $('#market-Btn-closed').remove();
        }

        if ($('#Market').length > 0) {
            Market.CalcResults();
        }
        else if (Settings.GetSetting('ShowMarketFilter')) {
            Market.Show();
        }
    }
});

FH.proxy.addCustomHandler('ResourcesUpdated', () => {
    if ($('#Market').length === 0) return;

    Market.UpdateDropdowns();
    if (!Market.OnlyMissing) return;

    let previous = JSON.stringify(Market.MissingGoods);
    Market.CalcMissingGoods();
    if (JSON.stringify(Market.MissingGoods) !== previous) Market.CalcResults();
});


/**
 * Market function
 */
let Market = {
    Trades: [],
    Offer: [],
    Need: [],
    MinQuantity: 10,
    MaxResults: 100,
    OnlyAffordable: false,
    OnlyMissing: false,
    MissingThreshold: 1000,
    MissingGoods: [],

    TradePartnerNeighbor: true,
    TradePartnerGuild: true,
    TradePartnerFriend: true,
    ShowOwnOffers: false,

    TradeForHigher: true,
    TradeForEqual: true,
    TradeForLower: true,

    TradeAdvantage: true,
    TradeFairStock: true,
    TradeFair: true,
    TradeDisadvantage: false,

    FiltersLoaded: false,

    FilterKeys: ['Offer', 'Need', 'MinQuantity', 'MaxResults', 'OnlyAffordable', 'OnlyMissing', 'MissingThreshold',
        'TradePartnerNeighbor', 'TradePartnerGuild', 'TradePartnerFriend', 'ShowOwnOffers',
        'TradeForHigher', 'TradeForEqual', 'TradeForLower',
        'TradeAdvantage', 'TradeFairStock', 'TradeFair', 'TradeDisadvantage'],

    LoadFilters: () => {
        if (Market.FiltersLoaded) return;
        Market.FiltersLoaded = true;

        let saved = JSON.parse(FH.Storage.getItem('MarketFilters') || '{}');
        if (!saved || typeof saved !== 'object') return;

        for (let key of Market.FilterKeys) {
            if (!(key in saved)) continue;
            let value = saved[key];
            let current = Market[key];

            if (typeof value !== typeof current || Array.isArray(value) !== Array.isArray(current)) continue;
            if (typeof value === 'number' && !isFinite(value)) continue;

            Market[key] = value;
        }
    },


    SaveFilters: () => {
        let data = {};
        for (let key of Market.FilterKeys) {
            data[key] = Market[key];
        }
        FH.Storage.setItem('MarketFilters', JSON.stringify(data));
    },


	/**
	 * Create a div-box for the DOM + Eventlistener
	 */
    Show: (event = true)=> {
        if ($('#Market').length === 0) {
            Market.LoadFilters();

            FH.HTML.Box({
                id: 'Market',
                title: FH.t('Boxes.Market.Title'),
                auto_close: true,
                dragdrop: true,
                minimize: true,
                resize: true,
                settings: Market.ShowSettingsButton
            });

            FH.HTML.AddCssFile('market');

            $('#Market').on('click', '.custom-select__trigger', function () {
                let $select = $(this).closest('.custom-select').toggleClass('dd-open');

                if ($select.hasClass('dd-open')) $select.find('.dropdown-search').val('').trigger('input').trigger('focus');
            });

            // close the open dropdown when clicking anywhere else
            $(document).off('click.marketDropdown').on('click.marketDropdown', function (e) {
                $('#Market .custom-select.dd-open').not($(e.target).closest('.custom-select')).removeClass('dd-open');
            });

            // search, a matching era shows all of its goods
            $('#Market').on('input', '.dropdown-search', function () {
                let term = $(this).val().trim().toLowerCase(),
                    $options = $(this).closest('.custom-options'),
                    found = false;

                $options.find('.era-group').each(function () {
                    let eraMatches = $(this).children('.era').text().toLowerCase().includes(term),
                        groupMatches = false;

                    $(this).children(':not(.era)').each(function () {
                        let isMatch = eraMatches || $(this).find('.name').text().toLowerCase().includes(term);
                        if (isMatch) groupMatches = true;
                        $(this).toggle(isMatch);
                    });
                    $(this).toggle(groupMatches);
                    if (groupMatches) found = true;
                });

                $options.find('.all').toggle(term === '');
                $options.find('.no-results').toggle(!found);
                $options.scrollTop(0);
            });

            $('#Market').on('change', '.custom-option input', function () {
                let func = $(this).closest('.custom-select').data('function'),
                    { good, era } = $(this).data();

                if (good === undefined && era === undefined) {
                    Market[func] = [];
                }
                else {
                    let goods = good !== undefined ? [good] : FH.Goods.List.slice(era * 5, era * 5 + 5).map(x => x.id);

                    Market[func] = Market[func].filter(id => !goods.includes(id));
                    if (this.checked) Market[func].push(...goods);
                }
                Market.UpdateDropdowns();
                Market.CalcResults();
            });

            $('#Market').on('change', 'input[type=checkbox][data-filter]', function () {
                Market[$(this).data('filter')] = this.checked;
                Market.CalcResults();
            });

            // an empty field keeps the last valid value and shows it again when leaving the field
            $('#Market').on('input', 'input[type=number][data-filter]', function () {
                if (this.value === '') return;

                Market[$(this).data('filter')] = Math.max(this.min, parseFloat(this.value));
                Market.CalcResults();
            });

            $('#Market').on('focusout', 'input[type=number][data-filter]', function () {
                this.value = Market[$(this).data('filter')];
            });
        }
        else if (!event) {
            FH.HTML.CloseOpenBox('Market');
            return;
        }

        Market.CalcBody();
    },


    CalcMissingGoods: () => {
        Market.MissingGoods = [];

        for (let i = 0; i < FH.Goods.List.length; i += 5) {
            let eraGoods = FH.Goods.List.slice(i, i + 5),
                highest = Math.max(...eraGoods.map(good => FH.RessourceStock[good.id] || 0));

            for (let good of eraGoods) {
                if (highest - (FH.RessourceStock[good.id] || 0) > Market.MissingThreshold) Market.MissingGoods.push(good.id);
            }
        }
    },


	// Draws the filters
    CalcBody: () => {
        let h = [],
            checkbox = (key, tooltip = '') => `<label class="game-cursor"${tooltip ? ` title="${FH.HTML.Tooltip(FH.t(tooltip))}"` : ''}><input class="game-cursor" type="checkbox" data-filter="${key}" ${Market[key] ? 'checked' : ''}>${FH.t('Boxes.Market.' + key)}</label>`;

        h.push(`<div class="dark-bg p5" style="margin-bottom: 3px;">`);
        h.push(`<div style="float:right" class="text-right"><span class="btn btn-mid" onclick="MarketOffers.Show(false)">${FH.t('Boxes.MarketOffers.Title')}</span><br>`);
        h.push(`<span class="btn btn-mid my-5" onclick="MarketOffers.ShowEvents(false)">${FH.t('Boxes.MarketOffers.Events')}</span></div>`);
        h.push(`<div class="filters">
            <div class="flex gap5 start">`);
        h.push(`<b>${FH.t('General.Goods')}</b>`);

        for (let func of ['Offer', 'Need']) {
            let options = '';

            for (let era = 0; era < Technologies.Eras.NextEra - Technologies.Eras.BronzeAge; era++) {
                if (FH.Goods.List.length < 5 * (era + 1)) break; // Era does not exist yet

                options += `<div class="era-group"><label class="custom-option era clickable"><input type="checkbox" class="clickable" data-era="${era}">${FH.t('Eras.' + (era + Technologies.Eras.BronzeAge))}</label>`;
                for (let good of FH.Goods.List.slice(era * 5, era * 5 + 5)) {
                    options += `<label class="custom-option clickable"><input type="checkbox" class="clickable" data-good="${good.id}"><span class="goods-sprite sprite-35 ${good.id}"></span><span class="name">${good.name}</span><span class="stock"></span></label>`;
                }
                options += `</div>`;
            }

            h.push(`<div>${FH.t('Boxes.Market.' + func)}
                <div class="custom-select-wrapper">
                    <div class="custom-select" data-function="${func}">
                        <div class="custom-select__trigger clickable">
                            <span class="trigger"></span>
                            <div class="arrow"></div>
                        </div>
                        <div class="custom-options">
                            <input type="search" class="dropdown-search" placeholder="${FH.t('General.Search')}">
                            <label class="custom-option all clickable"><input type="checkbox" class="clickable">${FH.t('Boxes.Market.AllGoods')}</label>
                            ${options}
                            <div class="no-results p5">${FH.t('Boxes.Market.NoResults')}</div>
                        </div>
                    </div>
                </div></div>`);
        }

        h.push(`<label class="game-cursor">${FH.t('Boxes.Market.MinQuantity')}<br/><input type="number" data-filter="MinQuantity" step="1" min="0" max="1000000" value="${Market.MinQuantity}"></label>
            <div class="flex gap5 start itemscenter p2 missing-filter">
            ${checkbox('OnlyMissing', '')}
            <label class="game-cursor">${FH.helper.str.Replacer(FH.t('Boxes.Market.MissingThreshold'), { 'amount': `<input type="number" data-filter="MissingThreshold" step="100" min="0" max="1000000" value="${Market.MissingThreshold}">` })}</label>
        </div>
        </div>`);

        h.push(`<div class="flex gap5 start p2">
            <b>${FH.t('Boxes.Market.TradeForGoods')}</b>
            ${checkbox('TradeForHigher')}
            ${checkbox('TradeForEqual')}
            ${checkbox('TradeForLower')}
        </div>`);

        h.push(`<div class="flex gap5 start p2">
            <b>${FH.t('Boxes.Market.TradePartner')}</b>
            ${checkbox('TradePartnerNeighbor')}
            ${checkbox('TradePartnerGuild')}
            ${checkbox('TradePartnerFriend')}
            ${checkbox('ShowOwnOffers')}
        </div>`);

        h.push(`<div class="flex gap5 start bbd p2">
            <b>${FH.t('Boxes.Market.Rating')}</b>
            ${checkbox('TradeAdvantage')}
            ${checkbox('TradeFairStock', 'Boxes.Market.TradeFairStockTT')}
            ${checkbox('TradeFair')}
            ${checkbox('TradeDisadvantage')}
        </div>`);

        h.push(`<div class="flex gap5 start p2">
            ${checkbox('OnlyAffordable')}
            <label class="game-cursor"><input type="number" data-filter="MaxResults" step="1" min="1" max="1000000" value="${Market.MaxResults}"> ${FH.t('Boxes.Market.MaxResults')}</label>
        </div>`);

        h.push(`</div></div>`);

        // Table
        h.push(`<table class="foe-table exportable">
            <thead class="sticky">
            <tr>
            <th data-export2="Offered goods" data-export3="Offered amount" colspan="3">${FH.t('Boxes.Market.OfferColumn')}</th>
            <th data-export2="Requested goods" data-export3="Requested amount" colspan="3">${FH.t('Boxes.Market.NeedColumn')}</th>
            <th data-export="Rate">${FH.t('Boxes.Market.RateColumn')}</th>
            <th data-export="Player">${FH.t('Boxes.Market.PlayerColumn')}</th>
            <th>${FH.t('Boxes.Market.PageColumn')}</th>
            </tr>
        </thead>
        <tbody class="trades"></tbody>
        </table>
        <div class="no-results text-center">${FH.t('Boxes.Market.NoResults')}</div>`);

        $('#MarketBody').html(h.join(''));

        Market.UpdateDropdowns();
        Market.CalcResults();
    },


	// Shows the current Offer/Need selection and the stock in the dropdowns
    UpdateDropdowns: () => {
        $('#Market .custom-select').each(function () {
            let selected = FH.Goods.List.filter(good => Market[$(this).data('function')].includes(good.id)),
                icon = (good) => `<span class="goods-sprite sprite-35 ${good.id}"></span>`,
                trigger = selected.slice(0, 4).map(icon).join('') + (selected.length > 4 ? `+${selected.length - 4}` : '');

            if (selected.length === 0) trigger = FH.t('Boxes.Market.AllGoods');
            if (selected.length === 1) trigger = icon(selected[0]) + selected[0].name;

            $(this).find('.all input').prop('checked', selected.length === 0);

            $(this).find('.era-group').each(function () {
                let $era = $(this).find('.era input'),
                    $goods = $(this).find('[data-good]');

                $goods.each(function () {
                    let id = $(this).data('good');

                    this.checked = selected.some(good => good.id === id);
                    $(this).siblings('.stock').text(FH.HTML.Format(FH.RessourceStock[id] || 0));
                });

                let count = $goods.filter(':checked').length;
                $era.prop({ checked: count === 5, indeterminate: count > 0 && count < 5 });
                if (count === 5 && selected.length === 5) trigger = $era.parent().text();
            });

            $(this).find('.trigger').html(trigger);
        });
    },


    CalcResults: () => {
        Market.SaveFilters();
        Market.CalcMissingGoods();

        let h = [];

        let Counter = 0;
        let Pos = 0,
            OwnPos = 0;
        for (let i = 0; i < Market.Trades.length; i++) {
            if (Counter >= Market.MaxResults) break;

            let Trade = Market.Trades[i];
            if (Market.TestFilter(Trade)) {
                let OfferGoodID = Trade['offer']['good_id'],
                    NeedGoodID = Trade['need']['good_id'],
                    OfferEra = Technologies.Eras[FH.Goods.Data[OfferGoodID]['era']],
                    NeedEra = Technologies.Eras[FH.Goods.Data[NeedGoodID]['era']],
                    OfferTT = FH.helper.str.Replacer(FH.t('Boxes.Market.OfferTT'), { 'era': FH.t('Eras.' + OfferEra), 'stock': FH.HTML.Format(FH.RessourceStock[OfferGoodID] || 0) }),
                    NeedTT = FH.helper.str.Replacer(FH.t('Boxes.Market.NeedTT'), { 'era': FH.t('Eras.' + NeedEra), 'stock': FH.HTML.Format(FH.RessourceStock[NeedGoodID] || 0) }),
                    CurrentPos = (Trade['merchant']['is_self'] ? OwnPos : Pos);

                h.push(`<tr>
                    <td class="goods-image"><span class="goods-sprite sprite-35 ${FH.Goods.Data[OfferGoodID]['id']}"></span></td>
                    <td><span class="td-tooltip" title="${FH.HTML.Tooltip(OfferTT)}">${FH.Goods.Data[OfferGoodID]['name']}</span></td>
                    <td class="text-right"><strong class="td-tooltip" title="${FH.HTML.Tooltip(OfferTT)}">${Trade['offer']['value']}</strong></td>
                    <td class="goods-image"><span class="goods-sprite sprite-35 ${FH.Goods.Data[NeedGoodID]['id']}"></span></td>
                    <td><span class="td-tooltip" title="${FH.HTML.Tooltip(NeedTT)}">${FH.Goods.Data[NeedGoodID]['name']}</span></td>
                    <td class="text-right"><strong class="td-tooltip" title="${FH.HTML.Tooltip(NeedTT)}">${Trade['need']['value']}</strong></td>
                    <td class="text-center">${FH.HTML.Format(FH.Main.round(Trade['offer']['value'] / Trade['need']['value'] * 100) / 100)}</td>
                    <td>${Trade['merchant']['name']}</td>
                    <td class="text-center">${Math.floor(CurrentPos / 10 + 1)}-${CurrentPos % 10 + 1}</td>
                </tr>`);

                Counter += 1;
            }

            if (Trade['merchant']['is_self']) { //Eigene Handel rausfiltern
                OwnPos += 1;
            }
            else {
                Pos += 1;
            }
        }

        $('#Market > .tooltip').remove();
        $('#Market .trades').html(h.join(''));
        $('#Market .trades').closest('table').next('.no-results').toggle(Counter === 0);

        $('#Market .td-tooltip').tooltip({
            html: true,
            container: '#Market'
        });
    },


	/**
	 * Filter function
	 *
	 * @param Trade
	 * @returns {boolean}
	 */
    TestFilter: (Trade) => {
        if (Trade['id'] < 0) { // 10:1 Händler immer ausblenden
            return false;
        }

        //Offer
        if (Market.Offer.length > 0 && !Market.Offer.includes(Trade['offer']['good_id'])) {
            return false;
        }

        //Need
        if (Market.Need.length > 0 && !Market.Need.includes(Trade['need']['good_id'])) {
            return false;
        }

        let IsOwnOffer = Trade['merchant']['is_self'],
            Received = IsOwnOffer ? Trade.need : Trade.offer,
            Paid = IsOwnOffer ? Trade.offer : Trade.need;

        //MinQuantity
        if (!(IsOwnOffer || Trade['merchant']['is_guild_member'] || Trade['offer']['value'] >= Market.MinQuantity)) { //ignore MinQuantity for guild members and own offers
            return false;
        }

        // only Affordable, own offers are already paid
        if (Market.OnlyAffordable && !IsOwnOffer && Paid.value > (FH.RessourceStock[Paid.good_id] || 0)) {
            return false;
        }

        // only missing goods, without paying with another missing good
        if (Market.OnlyMissing && (!Market.MissingGoods.includes(Received.good_id) || Market.MissingGoods.includes(Paid.good_id))) {
            return false;
        }

        //Tradepartner
        if (IsOwnOffer) {
            if (!Market.ShowOwnOffers) {
                return false;
            }
        }
        else { //Not self
            if (!((Market.TradePartnerNeighbor && Trade['merchant']['is_neighbor']) || (Market.TradePartnerGuild && Trade['merchant']['is_guild_member']) || (Market.TradePartnerFriend && Trade['merchant']['is_friend']))) {
                return false;
            }
        }
        
        let OfferGoodID = Trade['offer']['good_id'],
            NeedGoodID = Trade['need']['good_id'],
            OfferEra = Technologies.Eras[FH.Goods.Data[OfferGoodID]['era']],
            NeedEra = Technologies.Eras[FH.Goods.Data[NeedGoodID]['era']],
            EraDiff = OfferEra - NeedEra;

        if (EraDiff > 0 && !Market.TradeForHigher) {
            return false;
        }
        if (EraDiff === 0 && !Market.TradeForEqual) {
            return false;
        }
        if (EraDiff < 0 && !Market.TradeForLower) {
            return false;
        }

        let Rate = Trade['offer']['value'] / Trade['need']['value'];
        let Rating = Rate * Math.pow(2, EraDiff);

        let CurrentTradeAdvantage = (IsOwnOffer ? Market.TradeDisadvantage : Market.TradeAdvantage);
        if (Rating > 1 && !CurrentTradeAdvantage) {
            return false;
        }

        if (Rating === 1) { // Fair
            if ((FH.RessourceStock[Received.good_id] || 0) + Received.value/2 < (FH.RessourceStock[Paid.good_id] || 0) - Paid.value/2) { //Stock is higher
                if (!Market.TradeFairStock) {
                    return false;
                }
            }
            else { // Stock is lower or equal
                if (!Market.TradeFair) {
                    return false;
                }
            }
        }

        let CurrentTradeDisadvantage = (IsOwnOffer ? Market.TradeAdvantage : Market.TradeDisadvantage);
        if (Rating < 1 && !CurrentTradeDisadvantage) {
            return false;
        }

        return true;
    },


    ShowSettingsButton: () => {
		let autoOpen = Settings.GetSetting('ShowMarketFilter');

        let h = [];
        h.push(`${FH.t('Boxes.General.Export')}: <span class="btn-group"><button class="btn" onclick="FH.HTML.ExportTable($('#MarketBody').find('.foe-table.exportable'), 'csv', 'Market')">CSV</button>`);
        h.push(`<button class="btn" onclick="FH.HTML.ExportTable($('#MarketBody').find('.foe-table.exportable'), 'json', 'Market')">JSON</button></span>`);
        h.push(`<p><input id="autoStartMarket" name="autoStartMarket" value="1" type="checkbox" ${(autoOpen === true) ? ' checked="checked"' : ''} /> <label for="autoStartMarket">${FH.t('Boxes.Market.Settings.Autostart')}</label></p>`);

        h.push(`<p><button onclick="Market.SaveSettings()" id="save-market-settings" class="btn saveSettings">${FH.t('Boxes.Settings.Save')}</button></p>`);

        $('#MarketSettingsBox').html(h.join(''));
    },


    SaveSettings: () => {
        let value = false;
		if ($("#autoStartMarket").is(':checked'))
			value = true;

		FH.Storage.setItem('ShowMarketFilter', value);
		$(`#MarketSettingsBox`).remove();
    },
};
