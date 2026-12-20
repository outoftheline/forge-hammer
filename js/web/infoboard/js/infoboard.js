/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
*/

// neues Postfach
FH.proxy.addHandler('ConversationService', 'getOverviewForCategory', (data, postData) => {
    FH.Main.setConversations(data.responseData.category, true);
});

FH.proxy.addHandler('ConversationService', 'getCategory', (data, postData) => {
    FH.Main.setConversations(data.responseData);
});

let Infoboard = {

    InjectionLoaded: false,
    PlayInfoSound: true,
    SavedFilter: ["auction", "ge", "gbg", "qi", "trade", "level", "msg", "text"],
    SavedTextFilter: "",
    DebugWebSocket: false,
    History: [],
    MaxEntries: 500,
    PageSize: 200,
    Offset: 0,
    WelcomeAt: null,
    DefaultHistory: 500,
    WarnHistory: 2000,
    GbgProvShortNameFl: true,
    OriginalDocumentTitle: document.title,
    TitleBlinkEvent: null,

    /**
     * Setzt einen ByPass auf den WebSocket und "hört" mit
     * */
    Init: () => {
        FH.proxy.addRawWsHandler(data => {
            Infoboard.HandleMessage('in', data);
        });

        // Der Spieler ist wieder im FoE Tab
        window.onfocus = function() {
            // Infoboard.StopTitleBlinking();
        };
    },


    Show: () => {
        let StorageHeader = FH.Storage.getItem('ConversationsHeaders');

        if (FH.Main.Conversations.length === 0 && StorageHeader !== null) 
            FH.Main.Conversations = JSON.parse(StorageHeader);

        Infoboard.Box();
    },


    /**
     * Erzeugt die Box wenn noch nicht im DOM
     *
     */
    Box: () => {
        if ($('#BackgroundInfo').length === 0) {
            let spk = FH.Storage.getItem('infoboxTone');
            if (spk === null) {
                FH.Storage.setItem('infoboxTone', 'deactivated');
                Infoboard.PlayInfoSound = false;

            } else 
                Infoboard.PlayInfoSound = (spk !== 'deactivated');
            
            if (FH.Storage.getItem("infoboxSavedFilter") === null)
                FH.Storage.setItem("infoboxSavedFilter", JSON.stringify(Infoboard.SavedFilter));
            else
                Infoboard.SavedFilter = JSON.parse(FH.Storage.getItem("infoboxSavedFilter"));

            if (FH.Storage.getItem("infoboxTextFilter") === null)
                FH.Storage.setItem("infoboxTextFilter", Infoboard.SavedTextFilter);
            else
                Infoboard.SavedTextFilter = FH.Storage.getItem("infoboxTextFilter");

            FH.HTML.Box({
                id: 'BackgroundInfo',
                title: FH.t('Boxes.Infobox.Title'),
                auto_close: true,
                dragdrop: true,
                resize: true,
                minimize: true,
                speaker: 'infoboxTone',
                settings: Infoboard.ShowSettings,
                popout: {w:500,h:600}
            });
            FH.HTML.AddCssFile('infoboard');

        } else {
            return FH.HTML.CloseOpenBox('BackgroundInfo');
        }

        let div = $('#BackgroundInfo'),
            h = [];

        // Filter
        h.push('<div class="filter-row sticky">');

        h.push('<div class="dropdown">');
        h.push('<input type="checkbox" class="dropdown-checkbox" id="infobox-checkbox-toggle"><label class="dropdown-label" for="infobox-checkbox-toggle">' + FH.t('Boxes.Infobox.Filter') + '</label><span class="arrow"></span>');

        h.push('<ul>');
        h.push('<li><label><input type="text" data-type="text" placeholder="1.9|A1: M" class="textfilter filter-msg" value=' + (Infoboard.SavedFilter.includes("text") ? Infoboard.SavedTextFilter : "") + '></label></li>');
        h.push('<li><label><input type="checkbox" data-type="favorites" class="filter-msg" ' + (Infoboard.SavedFilter.includes("favorites") ? "checked" : "") + '> ' + FH.t('Boxes.Infobox.FilterFavorites') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="msg" class="filter-msg" ' + (Infoboard.SavedFilter.includes("msg") ? "checked" : "") + '> ' + FH.t('Boxes.Infobox.FilterMessage') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="level" class="filter-msg" ' + (Infoboard.SavedFilter.includes("level") ? "checked" : "") + '> ' + FH.t('Boxes.Infobox.FilterLevel') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="ge" class="filter-msg" ' + (Infoboard.SavedFilter.includes("ge") ? "checked" : "") + '> ' + FH.t('Boxes.General.Guild_Expedition.short') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="gbg" class="filter-msg" ' + (Infoboard.SavedFilter.includes("gbg") ? "checked" : "") + '> ' + FH.t('Boxes.General.Guild_Battlegrounds.short') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="qi" class="filter-msg" ' + (Infoboard.SavedFilter.includes("qi") ? "checked" : "") + '> ' + FH.t('Boxes.General.Quantum_Incursion.short') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="auction" class="filter-msg" ' + (Infoboard.SavedFilter.includes("auction") ? "checked" : "") + '> ' + FH.t('Boxes.Infobox.FilterAuction') + '</label></li>');
        h.push('<li><label><input type="checkbox" data-type="trade" class="filter-msg" ' + (Infoboard.SavedFilter.includes("trade") ? "checked" : "") + '> ' + FH.t('Boxes.Infobox.FilterTrade') + '</label></li>');
        h.push('</ul>');
        h.push('</div>');

        h.push('<span class="infobox-pager">');
        h.push('<button class="btn btn-slim" data-page="newest">«</button><button class="btn btn-slim" data-page="newer">‹</button>');
        h.push('<span class="infobox-pager-label"></span>');
        h.push('<button class="btn btn-slim" data-page="older">›</button>');
        h.push('</span>');

        h.push('<button class="btn btn-mid btn-reset-box">' + FH.t('Boxes.Infobox.ResetBox') + '</button>');
        h.push('</div>');

        h.push('<ul id="BackgroundInfoList" class="foe-table">');
        h.push('</ul>');

        div.find('#BackgroundInfoBody').html(h.join(''));
        div.show();

        Infoboard.FilterInput();
        Infoboard.ResetBox();

        Infoboard.WelcomeAt = Infoboard.History.length ? null : new Date();
        Infoboard.Offset = 0;
        Infoboard.LoadLimits();
        Infoboard.TrimHistory();
        Infoboard.Render();

        div.on('click', '.infobox-pager button', function () {
            let count = Infoboard.Filtered().length;

            switch ($(this).data('page')) {
                case 'newest': Infoboard.Offset = 0; break;
                case 'newer': Infoboard.Offset = Math.max(0, Infoboard.Offset - Infoboard.PageSize); break;
                case 'older': if (Infoboard.Offset + Infoboard.PageSize < count) Infoboard.Offset += Infoboard.PageSize; break;
            }

            Infoboard.Render();
            $('#BackgroundInfoBody').scrollTop(0);
        });

        if (!Settings.GetSetting('EnableSound'))
            $('#infoboxTone').hide();

        div.on('click', '#infoboxTone', function () {
            let disabled = $(this).hasClass('deactivated');

            FH.Storage.setItem('infoboxTone', (disabled ? '' : 'deactivated'));
            Infoboard.PlayInfoSound = !!disabled;

            if (disabled === true) 
                $('#infoboxTone').removeClass('deactivated');
            else 
                $('#infoboxTone').addClass('deactivated');
        });

        div.on('click', '.fav', function () {
            let id = $(this).parent().parent().data('id');
            let favorites = JSON.parse(FH.Storage.getItem('infoboxFavs')) || [];
            let favFound = favorites.find(x => x == id);
            let favEl = $('[data-id="'+id+'"] .fav');
            if (favEl.hasClass('active')) {
                favEl.text('☆');
                favEl.attr('data-original-title',FH.t('Boxes.General.FavoritesAdd'));
            }
            else {
                favEl.text('★');
                favEl.attr('data-original-title',FH.t('Boxes.General.FavoritesRemove'));
            }

            $('[data-id="'+id+'"] .fav').toggleClass('active')

            if (!favFound) 
                favorites.push(id);
            else
                favorites.splice(favorites.indexOf(id), 1);

            FH.Storage.setItem('infoboxFavs', JSON.stringify(favorites));
        });
    },


    HandleMessage: async (dir, data) => {
        let Msg = data[0];

        if (!Msg || !Msg.requestClass) return;

        let c = Msg.requestClass,
            m = Msg.requestMethod,
            t = Msg.responseData?.type || '',
            functionName = c + '_' + m + t;

        if (Infoboard.DebugWebSocket) console.log(JSON.stringify(data));

        if (!Info[functionName]) return;

        let bd = await Info[functionName](Msg['responseData']);
        if (!bd) return;

        Infoboard.PostMessage(bd);
    },


    /**
     * Records a message while the window is open. Only the current page is in the page: a long list froze the game on every new row.
     */
    PostMessage: (bd) => {
        if (!bd['date']) bd['date'] = new Date();

        if ($('#BackgroundInfo').length === 0) return;

        Infoboard.History.push(bd);
        let trimmed = Infoboard.TrimHistory();

        if (Infoboard.PlayInfoSound && Infoboard.SavedFilter.includes(bd.class) && Infoboard.TextMatches(bd)) {
            FH.helper.sounds.play("Infoboard");
        }

        let favorites = Infoboard.Favorites(),
            count = Infoboard.Filtered().length;

        // the oldest rows of the page may just have left the history
        if (trimmed && Infoboard.Offset + Infoboard.PageSize >= count) return Infoboard.Render();

        if (!Infoboard.Matches(bd, favorites)) return Infoboard.UpdatePager(count);

        // an older page keeps showing the same messages
        if (Infoboard.Offset > 0) {
            Infoboard.Offset++;
            return Infoboard.UpdatePager(count);
        }

        let list = $('#BackgroundInfoList');
        list.prepend(Infoboard.RowHtml(bd, favorites));

        if (count > Infoboard.PageSize) {
            list.children('.welcome').remove();
            list.children().slice(Infoboard.PageSize).remove();
        }

        Infoboard.UpdatePager(count);
    },


    /**
     * History size: nothing saved = the default, an empty field or 0 = no limit. The page size is kept within its limits.
     */
    LoadLimits: () => {
        let history = FH.Storage.getItem('EntryCount'),
            page = parseInt(FH.Storage.getItem('infoboxPageSize'));

        Infoboard.MaxEntries = history === null ? Infoboard.DefaultHistory : Math.max(0, parseInt(history) || 0);
        Infoboard.PageSize = Math.min(500, Math.max(20, page || 200));
    },


    TrimHistory: () => {
        let extra = Infoboard.MaxEntries > 0 ? Infoboard.History.length - Infoboard.MaxEntries : 0;
        if (extra > 0) Infoboard.History.splice(0, extra);
        return extra > 0;
    },


    Favorites: () => JSON.parse(FH.Storage.getItem('infoboxFavs')) || [],


    RowId: (bd) => bd.data || bd.img || bd.class,


    // the time is part of the searched text, as it was when the filter searched the rows
    TextMatches: (bd) => {
        let text = Infoboard.SavedFilter.includes('text') ? Infoboard.SavedTextFilter : '';
        if (!text) return true;

        let searched = (moment(bd.date).format('HH:mm:ss') + ' ' + bd.msg).toLowerCase();
        return text.split('|').some(e => searched.includes(e.toLowerCase()));
    },


    // "Favorites only" shows every favourite, whatever the other filters say
    Matches: (bd, favorites) => {
        if (Infoboard.SavedFilter.includes('favorites')) return favorites.some(x => x == Infoboard.RowId(bd));
        return Infoboard.SavedFilter.includes(bd.class) && Infoboard.TextMatches(bd);
    },


    /**
     * The messages that pass the filters, newest first
     */
    Filtered: () => {
        let favorites = Infoboard.Favorites(), list = [];

        for (let i = Infoboard.History.length - 1; i >= 0; i--) {
            if (Infoboard.Matches(Infoboard.History[i], favorites)) list.push(Infoboard.History[i]);
        }

        return list;
    },


    RowHtml: (bd, favorites) => {
        let cl = bd.img ? bd.img : bd.class,
            dataId = Infoboard.RowId(bd),
            favActive = favorites.some(x => x == dataId);

        return `<li data-id="${dataId}" class="${cl}">
                    <div class="icon"></div>
                    <div class="main">
                        <small><em>${moment(bd.date).format('HH:mm:ss')}</em></small>
                        <div>${bd.msg}</div>
                        <span class="clickable fav ${favActive ? 'active' : ''}"
                            data-original-title="${favActive ? 'Remove from favorites' : 'Add to favorites'}">
                            ${favActive ? '★' : '☆'}
                        </span>
                    </div>
                  </li>`;
    },


    /**
     * Draws the current page
     */
    Render: () => {
        let list = Infoboard.Filtered(),
            favorites = Infoboard.Favorites();

        if (Infoboard.Offset >= list.length) Infoboard.Offset = Math.max(0, list.length - Infoboard.PageSize);

        let rows = list.slice(Infoboard.Offset, Infoboard.Offset + Infoboard.PageSize).map(bd => Infoboard.RowHtml(bd, favorites));

        if (Infoboard.WelcomeAt && Infoboard.Offset + Infoboard.PageSize >= list.length) {
            rows.push(Infoboard.RowHtml({class: 'welcome', msg: FH.t('Boxes.Infobox.Messages.Welcome'), date: Infoboard.WelcomeAt}, []));
        }

        $('#BackgroundInfoList').html(rows.join(''));
        $('#BackgroundInfoList [data-original-title]').tooltip({container: 'body'});

        Infoboard.UpdatePager(list.length);
    },


    /**
     * The pager text, first-last / total, plus the whole history in brackets when a filter hides some of it
     */
    UpdatePager: (count) => {
        let total = Infoboard.History.length,
            to = Math.min(Infoboard.Offset + Infoboard.PageSize, count),
            warn = total > Infoboard.WarnHistory;

        $('#BackgroundInfo .infobox-pager-label')
            .text(`${count ? Infoboard.Offset + 1 : 0}-${to} / ${count}` + (count !== total ? ` (${total})` : ''))
            .toggleClass('text-warning', warn)
            .attr('title', warn ? FH.helper.str.Replacer(FH.t('Boxes.Infobox.HistoryWarning'), {count: FH.HTML.Format(total)}) : '');

        $('#BackgroundInfo .infobox-pager [data-page="newest"], #BackgroundInfo .infobox-pager [data-page="newer"]').prop('disabled', Infoboard.Offset === 0);
        $('#BackgroundInfo .infobox-pager [data-page="older"]').prop('disabled', to >= count);
    },


    /**
     * Filter Message Type
     */
    FilterInput: () => {
        $('#BackgroundInfo').on('change', '.filter-msg', function () {
            $('.filter-msg').each(function () {
                if ($(this).is(':checked') || ($(this).data("type") === "text" && $(this).val() !== "")) {
                    if (!Infoboard.SavedFilter.includes($(this).data('type')))
                        Infoboard.SavedFilter.push($(this).data('type'));
                }
                else {
                    if (Infoboard.SavedFilter.includes($(this).data('type')))
                        Infoboard.SavedFilter.splice(Infoboard.SavedFilter.indexOf($(this).data('type')), 1);
                }
            });

            FH.Storage.setItem("infoboxSavedFilter", JSON.stringify(Infoboard.SavedFilter));
            Infoboard.SavedTextFilter = $('input[data-type="text"]').val();
            FH.Storage.setItem("infoboxTextFilter", Infoboard.SavedTextFilter);

            Infoboard.Offset = 0;
            Infoboard.Render();
        });
    },


    /**
     * Leert die Infobox, auf Wunsch
     *
     */
    ResetBox: () => {
        $('#BackgroundInfo').on('click', '.btn-reset-box', function () {
            Infoboard.History = [];
            Infoboard.WelcomeAt = null;
            Infoboard.Offset = 0;
            Infoboard.Render();
        });
    },
    

	ShowSettings: () => {
		let autoOpen = Settings.GetSetting('AutoOpenInfoBox');
		Infoboard.LoadLimits();

        let EntryCountTitle = FH.t('Settings.InfoboxEntryCount.Title'); //Dummy usage. Dont mark key for disposal yet. Might be useful later

        let h = [];
        h.push(`<p><input id="autoStartInfoboard" name="autoStartInfoboard" value="1" type="checkbox" ${(autoOpen === true) ? ' checked="checked"' : ''} />
                <label for="autoStartInfoboard">${FH.t('Boxes.Settings.Autostart')}</label></p>
                <p><a href="#" class="change-sound-link" onclick="Settings.OpenModuleSoundSettings(); return false;">${FH.t('Settings.ModuleSounds.ChangeSoundLink')}</a></p>
                <hr>
                <p><label for="infoboxentry-length">${FH.t('Settings.InfoboxEntryCount.Desc')}</label>
                <input class="setting-input" type="number" id="infoboxentry-length" step="1" min="0" value="${Infoboard.MaxEntries}"></p>
                <p><label for="infoboxpage-size">${FH.t('Settings.InfoboxPageSize.Desc')}</label>
                <input class="setting-input" type="number" id="infoboxpage-size" step="1" min="20" max="500" value="${Infoboard.PageSize}"></p>
                <button onclick="Infoboard.SaveSettings()" id="saveInfoboardSettings" class="btn saveSettings">${FH.t('Boxes.Settings.Save')}</button>
`);

        $('#BackgroundInfoSettingsBox').html(h.join(''));
    },


    SaveSettings: () => {        
        FH.Storage.setItem('AutoOpenInfoBox', $("#autoStartInfoboard").is(':checked'));
        FH.Storage.setItem('EntryCount', $("#infoboxentry-length").val());
        FH.Storage.setItem('infoboxPageSize', Math.min(500, Math.max(20, parseInt($("#infoboxpage-size").val()) || 200)));

		$(`#BackgroundInfoSettingsBox`).remove();

        Infoboard.LoadLimits();
        Infoboard.TrimHistory();
        Infoboard.Render();
    },
};


let Info = {
    GuildPoints: {},


    /**
     * Jmd hat in einer Auktion mehr geboten
     */
    ItemAuctionService_updateBid: (d) => {
        let PlayerLink = FH.Main.GetPlayerLink(d['player']['player_id'], d['player']['name']);

        return {
            class: 'auction',
            type: 'Auktion',
            msg: FH.helper.str.Replacer(
                FH.t('Boxes.Infobox.Messages.Auction'), {
                    player: PlayerLink,
                    amount: FH.HTML.Format(d['amount']),
                }
            )
        };
    },


    /**
     * Nachricht in einem bekannten Chat
     */
    ConversationService_getNewMessage: (d) => {
        let chat = FH.Main.Conversations.find(obj => obj.id === d['conversationId']),
            header, message, image = 'msg';

        if (chat && chat['hidden']){
            return undefined;
        }

        if (d['text'] !== '') {
            // normale Nachricht
            message = FH.HTML.escapeHtml(d['text']).replace(/(\r\n|\n|\r)/gm, '<br>');
        }
        else if (d['attachment']) {
            if (d['attachment']['type'] === 'great_building') {
                // legendäres Bauwerk
                message = FH.helper.str.Replacer(
                    FH.t('Boxes.Infobox.Messages.MsgBuilding'), {
                    building: FH.Main.CityEntities[d['attachment']['cityEntityId']]['name'],
                    level: d['attachment']['level']
                });
            }
            else if (d['attachment']['type'] === 'trade_offer') {
                // Handelsangebot
                message = `<div class="offer"><span title="${FH.Goods.Data[d['attachment']['offeredResource']]['name']}" class="goods-sprite sprite-50 ${d['attachment']['offeredResource']}"></span> <span>x<strong>${d['attachment']['offeredAmount']}</strong></span> <span class="sign">&#187</span> <span title="${FH.Goods.Data[d['attachment']['neededResource']]['name']}" class="goods-sprite sprite-50 ${d['attachment']['neededResource']}"></span> <span>x<strong>${d['attachment']['neededAmount']}</strong></span></div>`;
            }
        }

        if (chat) {
            if (chat.important) {
                image = 'msg-important';
            }
            else if (chat.favorite) {
                image = 'msg-favorite';
            }

            if (d.sender && d.sender.name) {
                // normale Chatnachricht (bekannte ID)
                if (d.sender.name === chat.title) {
                    header = '<div><strong class="bright">' + FH.Main.GetPlayerLink(d['sender']['player_id'], d['sender']['name']) + '</strong></div>';
                }
                else {
                    header = '<div><strong class="bright">' + FH.HTML.escapeHtml(chat['title']) + '</strong> - <em>' + FH.Main.GetPlayerLink(d['sender']['player_id'], d['sender']['name']) + '</em></div>';
                }
            }
            else {
                // Chatnachricht vom System (Betreten/Verlassen)
                header = '<div><strong class="bright">' + FH.HTML.escapeHtml(chat['title']) + '</strong></div>';
            }
        }
        else {
            return {
                class: 'msg',
                type: FH.t('Boxes.Infobox.FilterMessage'),
                msg: FH.HTML.escapeHtml(d.sender?.name||'') + '<div class="content">'+message+'</div>',
                img: 'msg',
                data: d.conversationId
            };
        }

        return {
            class: 'msg',
            type: FH.t('Boxes.Infobox.FilterMessage'),
            msg: header + '<div class="content">'+message+'</div>',
            img: image,
            data: d.conversationId
        };
    },


    /**
     * Nachricht in einem unbekannten Chat
     */
    ConversationService_getConversationUpdate: (d) => {
        let chat = FH.Main.Conversations.find(obj => obj.id === d['conversationId']);
        if (chat) return undefined;

        let message = '<div><strong class="bright">' + FH.t('Boxes.Infobox.UnknownConversation') + '</strong></div>';
        return {
            class: 'msg',
            type: FH.t('Boxes.Infobox.FilterMessage'),
            msg: message
        };
    },


    /**
     * GBG Map figths
     */
    GuildBattlegroundService_getProvinces: async (d) => {
        await FH.ExistenceConfirmed('GuildFights.SortedColors')

        let data = d[0];
        let bP = GuildFights.MapData['battlegroundParticipants'],
            prov;

        if (!data.id || data.id === 0) {
            prov = ProvinceMap.ProvinceData()[0];
        } else {
            prov = ProvinceMap.ProvinceData().find(o => (o['id'] === data.id));
        }

        if (data.lockedUntil !== undefined) {
            // keine Übernahme
            if (data.lockedUntil < Math.floor(FH.Main.getCurrentDateTime() / 1000) + 14390) return undefined;

            let p = bP.find(o => (o['participantId'] === data['ownerId'])),
                colors = GuildFights.SortedColors.find(c => (c['id'] === data['ownerId']));

            let tc = colors['highlight'],
                ts = colors['shadow'];

            return {
                class: 'gbg',
                type: FH.t('Boxes.General.Guild_Battlegrounds.short'),
                msg: FH.helper.str.Replacer(
                    FH.t('Boxes.Infobox.Messages.GildFightOccupied'), {
                    provinceName: prov['name'],
                    attackerColor: tc,
                    attackerShadow: ts,
                    attackerName: FH.HTML.escapeHtml(p['clan']['name']),
                    untilOccupied: moment.unix(data.lockedUntil).format('HH:mm:ss')
                }),
                img: 'gbg-lock'
            };
        }

        if (!data.conquestProgress[0]) return undefined;

        // Es wird gerade gekämpft
        let color = GuildFights.SortedColors.find(c => (c['id'] === data['ownerId'])), t = '', image;

        for (let i in data.conquestProgress) {
            if (!data.conquestProgress.hasOwnProperty(i))  break;

            let d = data.conquestProgress[i],
                p = bP.find(o => (o['participantId'] === d.participantId)),
                colors = GuildFights.SortedColors.find(c => (c['id'] === d.participantId));

            // es gibt mehrere Gilden in einer Provinz, aber eine kämpft gar nicht, überspringen
            if (Info.GuildPoints[data.id] !== undefined &&
                Info.GuildPoints[data.id][d.participantId] !== undefined &&
                Info.GuildPoints[data.id][d.participantId] === d['progress']) {

                continue;
            }

            let provLabel = prov['short'];

            if (color) {
                let tc = colors['highlight'], sc = color['highlight'],
                    ts = colors['shadow'], ss = color['shadow'];

                t += '<span style="color:' + tc + ';text-shadow: 0 1px 1px ' + ts + '">' + FH.HTML.escapeHtml(p['clan']['name']) + '</span>'
                  + ' ⚔ <span style="color:' + sc + ';text-shadow: 0 1px 1px ' + ss + '">' + provLabel + '</span>'
                  + ' (<strong>' + d['progress'] + '</strong>/<strong>' + d['maxProgress'] + '</strong>)<br>';
            }
            else {
                let tc = colors['highlight'],
                    ts = colors['shadow'];

                t += '<span style="color:' + tc + ';text-shadow: 0 1px 1px ' + ts + '">' + FH.HTML.escapeHtml(p['clan']['name']) + '</span>'
                  + ' ⚔ ' + provLabel + ' (<strong>' + d['progress'] + '</strong>/<strong>' + d['maxProgress'] + '</strong>)<br>';

            }

            if (image) {
                image = 'gbg-undefined';
            }
            else {
                image = 'gbg-' + colors['cid'];
            }

            if (Info.GuildPoints[data.id] === undefined) {
                Info.GuildPoints[data.id] = {};
            }

            // mitschreiben um keine Punkte doppelt auszugeben
            Info.GuildPoints[data.id][d.participantId] = d['progress'];
        }

        return {
            class: 'gbg',
            type: FH.t('Boxes.General.Guild_Battlegrounds.short'),
            msg: t,
            img: image
        };
    },


    /**
     * LG wurde gelevelt
     */
    OtherPlayerService_newEventgreat_building_contribution: (d) => {
        let newFP = -1,
            Entity = Object.values(FH.Main.CityEntities).find(obj => (obj['name'] === d['great_building_name'])),
            EntityID = Entity?.['id'],
            Level = d['level'] - 1;

        if (EntityID && GreatBuildings.Levels[EntityID]?.FPCosts[Level]) {
            newFP = GreatBuildings.GetLevelMaezen(EntityID, Level, FH.Main.ArkBonus)[d['rank'] - 1] || 0;
        }
        else if (d['rank'] >= 6) {
            newFP = 0;
        }

        let PlayerLink = FH.Main.GetPlayerLink(d['other_player']['player_id'], d['other_player']['name']);

        return {
            class: 'level',
            type: 'Level-Up',
            msg: FH.helper.str.Replacer(
                FH.t('Boxes.Infobox.Messages.LevelUp'), {
                    player: PlayerLink,
                    building: d['great_building_name'],
                    level: d['level'],
                    rank: d['rank'],
                    fps: newFP !== -1 ? newFP : '???'
                }
            )
        };
    },


    /**
     * Handel wurde angenommen
     */
    OtherPlayerService_newEventtrade_accepted: (d) => {
        let PlayerLink = FH.Main.GetPlayerLink(d['other_player']['player_id'], d['other_player']['name']);

        return {
            class: 'trade',
            type: FH.t('Boxes.Infobox.FilterTrade'),
            msg: FH.helper.str.Replacer(
                FH.t('Boxes.Infobox.Messages.Trade'), {
                'player': PlayerLink,
                'offer': FH.Goods.Data[d['offer']['good_id']]['name'],
                'offerValue': d['offer']['value'],
                'need': FH.Goods.Data[d['need']['good_id']]['name'],
                'needValue': d['need']['value']
            }
            )
        }
    },


    /**
     * Ein Gildenmitglied hat in der GEX gekämpft
     */
    GuildExpeditionService_receiveContributionNotification: (d) => {
        if (d['player']['player_id'] === FH.Player.ID) {
            return false;
        }

        let PlayerLink = FH.Main.GetPlayerLink(d['player']['player_id'], d['player']['name']);

        return {
            class: 'ge',
            type: 'GE',
            msg: FH.helper.str.Replacer(
                FH.t('Boxes.Infobox.Messages.GEX'), {
                'player': PlayerLink,
                'points': FH.HTML.Format(d['expeditionPoints'])
            }
            )
        };
    },

    GuildRaidsMapService_updateNodeCurrentProgress: (d) => {
        let nodeData = QiProgress.QiMap?.nodes?.find(x => x.id === d.nodeId);
        let image = ('qi-'+nodeData.type?.type);
        if (nodeData.type?.armyType !== undefined)
            image = ('qi-'+nodeData.type?.armyType||"") + '-' + (nodeData.type?.fightType||"");

        return {
            class: 'qi',
            type: 'QI',
            msg: FH.helper.str.Replacer(
                FH.t('Boxes.Infobox.Messages.QINodeProgress'), {
                'id': (""+d.nodeId).toUpperCase(),
                'points': FH.HTML.Format(d.currentProgress)
            }),
            img: image
        };
    },

    GuildRaidsMapService_updateState: (d) => {
        if (d.causingPlayerId === FH.Player.ID) return false;

        let nodeID = d.state.nodeId;
        let PlayerLink = FH.Main.GetPlayerLink(d.causingPlayerId, FH.Players.Dict[d.causingPlayerId]?.PlayerName) || '';
        let nodeData = QiProgress.QiMap.nodes?.find(x => x.id === nodeID);
        let image = ('qi-'+nodeData.type?.type) || 'qi';
        if (nodeData.type?.armyType !== undefined)
            image = ('qi-'+nodeData.type?.armyType||"") + '-' + (nodeData.type?.fightType||"");

        return {
            class: 'qi',
            type: 'QI',
            msg: FH.helper.str.Replacer(
                FH.t('Boxes.Infobox.Messages.QINodeFinished'), {
                'player': PlayerLink,
                'id': (""+nodeID).toUpperCase()
            }),
            img: image
        };
    }
};