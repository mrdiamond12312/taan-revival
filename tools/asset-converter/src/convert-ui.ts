import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';

import { collectQuads, type TSceneNode } from '@taan/game';
import sharp from 'sharp';

import { readArchive, type TFiles } from './client-files';
import { decodeDds, type TImage } from './dds-image';
import { drawMapPicture, type TMapView } from './map-picture';
import { parseMapScene } from './map-scene';
import { parseScene } from './scene-file';
import { renderQuads } from './scene-renderer';
import { parseButton, parseDigits } from './ui-layout';

const OUTPUT = resolve(import.meta.dirname, '../../../apps/web/public/assets/ui');

type TPart = [file: string, left: number, top: number];
type TPicture = { parts: TPart[]; width: number; height: number };

/** The client splits large pictures into tiles, as old graphics cards needed. */
const tiles = (path: string, width: number, height: number, count = 4): TPicture => ({
  parts: Array.from({ length: count }, (_, index) => [
    `${path}0${index + 1}.png`,
    (index % 2) * 512,
    Math.floor(index / 2) * 512,
  ]),
  width,
  height,
});
const halves = (path: string, width: number, height: number): TPicture => ({
  parts: [
    [`${path}1.png`, 0, 0],
    [`${path}2.png`, 512, 0],
  ],
  width,
  height,
});
const single = (path: string, width: number, height: number, left = 0, top = 0): TPicture => ({
  parts: [[`${path}.png`, left, top]],
  width,
  height,
});

/** By archive, then by the name of the converted file. */
const PICTURES: Record<string, Record<string, TPicture>> = {
  // In a match: the lines, the bar on their left, and what is written in.
  chat: {
    'chat-panel': single('chating_panel_02', 487, 106, -25),
    'chat-scroll': single('chating_panel_02', 24, 106),
    'chat-edit': {
      parts: [
        ['chat_edit_panel_01.png', 0, 0],
        ['chat_edit_panel_02.png', 512, 0],
      ],
      width: 596,
      height: 19,
    },
  },
  common: {
    'text-name': single('font_name', 36, 16),
    'text-type': single('font_type', 36, 16),
    'text-part': single('font_part', 32, 16),
    'text-exp': single('cmn_levelgage_big', 26, 16),
    panel: single('cmn_st_panelbg', 206, 197),
    'chat-thumb': single('scroll', 11, 11, -1, -11),
  },
  friend: {
    // Which of them stands for a room and which for a match is a guess.
    'place-lobby': single('messenger_onoff_s2', 11, 11),
    'place-match': single('messenger_onoff_s2', 11, 11, 0, -12),
    'place-offline': single('messenger_onoff_s2', 11, 11, -12, 0),
    'place-room': single('messenger_onoff_s2', 11, 11, -12, -12),
    'guild-bar-slot': single('guild_slot_bar', 198, 20),
    'guild-bar-info': single('guild_infowindow_bar', 370, 20),
    'guild-bar-ranking': single('guild_rank_bar', 212, 20),
    'guild-points': single('guild_point_bar', 387, 20),
    'messenger-page': single('htab_messenger', 79, 10, -1, -36),
    'messenger-tab': single('htab_messenger', 84, 22, -101, -1),
    'messenger-tab-on': single('htab_messenger', 84, 22, -1, -1),
    'group-closed': single('button_plusminus', 16, 16),
    'group-open': single('button_plusminus', 16, 16, -18, 0),
  },
  // Where each frame is in its sheet is in `default.xml`.
  style: {
    'frame-window': single('frame/frame', 120, 45, -4, -3),
    'frame-shade': single('frame/frame', 112, 17, -7, -55),
    'frame-button': single('frame/frame', 57, 17, 0, -78),
    'frame-button-over': single('frame/frame', 57, 17, -57, -78),
    'frame-button-down': single('frame/frame', 57, 17, -114, -78),
    'frame-button-off': single('frame/frame', 57, 17, -171, -78),
    'frame-text': single('frame/frame', 26, 19, -174, -100),
    // Not in `default.xml`: measured in the sheet.
    'frame-notice': single('frame/frame', 46, 47, -112, -187),
  },
  soul: {
    'soul-icon': single('msn_soul_icon_soul', 26, 18),
    'soul-mate': single('msn_soul_st_existslot', 387, 208),
    'soul-empty': single('msn_soul_st_emptyslot', 387, 208),
    'soul-shadow': single('msn_soul_st_shadow', 75, 16, -25, -7),
  },
  ranking: {
    'dialog-ranking': tiles('ranking_main', 936, 606),
    'ranking-head': single('ranking_person_list', 512, 49),
    'ranking-labels': single('userinfo_person', 128, 215),
    'ranking-up': single('ranking_arrow_up', 16, 16),
    'ranking-down': single('ranking_arrow_down', 16, 16),
    'ranking-equal': single('ranking_arrow_equal', 16, 16),
    'ranking-selected': single('ranking_bar_select', 32, 23),
    'ranking-by-name': single('search_charname', 62, 19),
    'ranking-by-rank': single('search_charrank', 62, 19),
  },
  mail: {
    'dialog-mail': tiles('mail_bg_', 826, 612),
    'dialog-mail-write': {
      parts: [
        ['mail_write_01.png', 0, 0],
        ['mail_write_02.png', 0, 193],
      ],
      width: 431,
      height: 616,
    },
    'mail-row': single('mail_list_on_off', 295, 46),
    'mail-row-selected': single('mail_list_on_off', 295, 46, 0, -47),
    'mail-paper-love': single('mail_write_bg_love', 349, 343),
    'mail-paper-battle': single('mail_write_bg_battle', 348, 338),
    'mail-icon-normal': single('mail_bt_normal', 38, 27, -13, -139),
    'mail-icon-love': single('mail_bt_love', 38, 27, -13, -139),
    'mail-icon-battle': single('mail_bt_battle', 38, 27, -13, -139),
  },
  loading: { 'bg-loading': tiles('lds_mainbg_', 1024, 768) },
  matchloadingstage: {
    'bg-match-loading': tiles('mtc_mainbg_', 1024, 768),
    'card-back': single('mtc_slot_cover', 206, 197),
    'card-front': single('slotcard/rms_load_slot', 206, 197),
    'text-versus': single('vs/vs', 128, 128),
  },
  loginstage: { 'bg-login': tiles('lgs_mainbg_', 1024, 768) },
  characterstage: { 'bg-character': tiles('chs_bg_', 1024, 768) },
  lobbystage: {
    'bg-lobby': tiles('lbs_mainbg_', 1024, 768),
    'dialog-create-room': single('lbs_crm_mainbg', 344, 337),
    'row-waiting': single('lbs_teamgameframe_open', 616, 31),
    'row-waiting-hover': single('lbs_teamgameframe_open', 616, 31, 0, -31),
    'row-playing': single('lbs_frame_play', 616, 31),
    'icon-versus': single('lbs_icon_pvtype_teamgame', 64, 32),
    'row-mission': single('lbs_missionframe_open', 616, 31),
    'row-mission-hover': single('lbs_missionframe_open', 616, 31, 0, -31),
    'icon-mission': single('lbs_icon_pvtype_mission', 64, 32),
    'icon-male': single('lbs_icon_male', 16, 16),
    'icon-female': single('lbs_icon_female', 16, 16),
    'header-room-number': single('lbs_bt_roomno', 53, 23),
    'header-user-count': single('lbs_bt_usercnt', 64, 23),
    'scroll-up': single('lbs_scroll_roomlist', 17, 17),
    'scroll-bar': single('lbs_scroll_roomlist', 17, 17, 0, -17),
    'scroll-down': single('lbs_scroll_roomlist', 17, 17, 0, -34),
    'icon-item': single('lbs_icon_mode_item', 32, 32),
    'icon-notem': single('lbs_icon_mode_notem', 32, 32),
    'icon-captain': single('lbs_icon_mode_captainitem', 32, 32),
    'icon-cap-notem': single('lbs_icon_mode_captainnotem', 32, 32),
    'title-mission': single('lbs_crm_title_mission', 128, 32),
    'title-versus': single('lbs_crm_title_vs', 128, 32),
  },
  roomstage: {
    'bg-room': tiles('rms_mainbg_', 1024, 768),
    'dialog-options': tiles('rms_st_gameopt_bg', 688, 684),
    'slot-blue': single('rms_slot_bg_blue', 206, 197),
    'slot-red': single('rms_slot_bg_red', 206, 197),
    'slot-closed': single('rms_slot_bg_closed', 209, 199),
    'text-ready-red': single('rms_slot_text', 65, 15),
    'text-ready-blue': single('rms_slot_text', 65, 15, 0, -15),
    'text-host': single('rms_slot_text', 65, 15, 0, -30),
    'map-selected': single('rms_tex_selectedmap', 130, 48),
    'mode-notem-small': single('rms_smallicon_mode_notem', 64, 32),
    'mode-item-small': single('rms_smallicon_mode_item', 64, 32),
    'mode-captain-small': single('rms_smallicon_mode_captainitem', 64, 32),
    'mode-cap-notem-small': single('rms_smallicon_mode_captainnotem', 64, 32),
    'dialog-captains': single('rms_bg_chief', 400, 400),
    'volunteer-red': single('rms_st_red_challenge', 84, 46),
    'volunteer-blue': single('rms_st_blue_challenge', 84, 46),
    'volunteer-none': single('rms_st_no_challenge', 84, 46),
    'difficulty-panel': single('rms_st_difficulty_backpanel', 195, 37),
    'difficulty-easy': single('rms_st_difficulty_easy', 82, 20),
    'difficulty-normal': single('rms_st_difficulty_normal', 82, 20),
    'difficulty-hard': single('rms_st_difficulty_hard', 82, 20),
  },
  selectweapon: {
    'dialog-weapon': tiles('swd_mainbg_', 940, 352, 2),
    'weapon-slot': single('swd_slot_bg', 87, 101),
    'weapon-slot-selected': single('swd_slot_bg', 87, 101, 0, -101),
  },
  shopstage: {
    'bg-shop': tiles('ss_mainbg_', 1024, 768),
    'shop-character': {
      parts: [
        ['ss_bg_characterinfo_01.png', 0, 0],
        ['ss_bg_characterinfo_02.png', 0, 512],
      ],
      width: 397,
      height: 641,
    },
    // The lower tiles begin with an empty row.
    'shop-items': {
      parts: [
        ['ss_item_bg_01.png', 0, 0],
        ['ss_item_bg_02.png', 512, 0],
        ['ss_item_bg_03.png', 0, 511],
        ['ss_item_bg_04.png', 512, 511],
      ],
      width: 545,
      height: 627,
    },
    // With the board of a bingo card in place of the character.
    'shop-bingo': {
      parts: [
        ['ss_bg_bingo_01.png', 0, 0],
        ['ss_bg_bingo_02.png', 0, 512],
      ],
      width: 397,
      height: 641,
    },
    'shop-new': single('ss_newitem', 64, 64),
    'shop-hot': single('ss_hotitem', 64, 64),
    'shop-gold': single('ss_st_goldicon', 38, 19),
    'shop-title-hot': single('ss_tittle_hot', 128, 40),
    'shop-title-beauty': single('ss_tittle_beauty', 128, 40),
    'shop-title-hair': single('ss_tittle_hair', 128, 40),
    'shop-title-fashion': single('ss_tittle_fashion', 128, 40),
    'shop-title-accessory': single('ss_tittle_accessory', 128, 40),
    'shop-title-game': single('ss_tittle_game', 128, 40),
    'shop-item': single('ss_bg_itempanel', 251, 105),
    'shop-item-selected': single('ss_bg_itempanel', 251, 105, 0, -105),
    'shop-silver': single('ss_st_hancoinicon', 38, 19),
    'shop-tried': single('ss_eq_icon_cover', 47, 47),
    'shop-colors': single('ss_palette_corver', 237, 135),
    'shop-color-cover': single('ss_palette_slot_cover', 16, 16),
    'shop-color-chosen': single('ss_palette_slot_select', 16, 16),
  },
  shopdialogui: {
    'dialog-shopping': {
      parts: [
        ['uibuydlg/ss_buydlg_mainbg01.png', 0, 0],
        ['uibuydlg/ss_buydlg_mainbg02.png', 512, 0],
        ['uibuydlg/ss_buydlg_mainbg03.png', 0, 512],
        ['uibuydlg/ss_buydlg_mainbg04.png', 512, 512],
      ],
      width: 530,
      height: 664,
    },
    'dialog-giving': {
      parts: [
        ['uigiftdlg/ss_giftdlg_mainbg01.png', 0, 0],
        ['uigiftdlg/ss_giftdlg_mainbg02.png', 512, 0],
        ['uigiftdlg/ss_giftdlg_mainbg03.png', 0, 512],
        ['uigiftdlg/ss_giftdlg_mainbg04.png', 512, 512],
      ],
      width: 530,
      height: 664,
    },
    'dialog-letter': {
      // The second part only repeats the lower edge.
      parts: [['uigiftdlg/ss_giftdlg_send01.png', 0, 0]],
      width: 486,
      height: 506,
    },
    'shopping-row': single('uibuycommon/ss_cmndlg_slot', 370, 55),
    'shopping-price': single('uibuycommon/ss_tex_combo', 150, 23),
  },
  bingo: {
    'dialog-bingo': tiles('bingo_bg_', 928, 624),
    'dialog-bingo-ring': halves('bingo_bg_select_0', 565, 240),
    'bingo-needs': single('bingo_item', 257, 477),
    'bingo-card-row': single('bingo_board/bb_bg_slot', 177, 46),
    'bingo-card-row-selected': single('bingo_board/bb_bg_slot', 177, 46, 0, -47),
    'bingo-burst': single('bingo_ani/bingo_effect_01', 128, 128),
    'text-bingo': single('bingo_ani/bingo_effect_02', 128, 32),
  },
  inventory: {
    'dialog-bag': {
      parts: [
        ['iv_my_absolute_bg_01.png', 0, 0],
        ['iv_my_bg_02.png', 512, 0],
        ['iv_my_bg_03.png', 0, 512],
        ['iv_my_bg_04.png', 512, 512],
      ],
      width: 967,
      height: 593,
    },
    'bag-worn': single('iv_icon_available', 51, 51),
    'set-option': single('iv_st_setoption', 64, 64),
    'dialog-jewelry': {
      parts: [
        ['iv_jewel_bg_01.png', 0, 0],
        ['iv_jewel_bg_02.png', 0, 512],
      ],
      width: 384,
      height: 600,
    },
    'dialog-info': {
      parts: [
        ['iv_other_bg01.png', 0, 0],
        ['iv_other_bg02.png', 0, 512],
      ],
      width: 476,
      height: 562,
    },
  },
  resultstage: {
    'bg-result': tiles('rst_bg_', 1024, 768),
    'result-card': single('selectcard/card_02', 112, 156),
    'result-card-turning': single('selectcard/turncard', 256, 64),
    'result-card-mine': single('rst_mycard', 112, 157),
    'result-card-title-gold': single('rst_text_gold', 54, 32),
    'result-card-title-exp': single('rst_text_exp', 94, 32),
    'result-card-exp': single('rst_icon_exp', 72, 64),
    ...Object.fromEntries(
      [10, 20, 50, 100, 200, 500, 1000].map((amount) => [
        `result-card-gold-${amount}`,
        single(`rst_icon_gold_${amount}`, 84, 64),
      ]),
    ),
    'text-pick-card': single('rst_selectcard_text', 256, 32),
  },
  resultwindow: {
    'result-table': halves('rw_st_mainpanel', 862, 340),
    'result-red': halves('rw_st_redpanel_', 830, 140),
    'result-blue': halves('rw_st_bluepanel_', 830, 140),
    'result-mine': halves('rw_myslot_', 786, 40),
    'result-win': single('rw_st_win', 32, 64),
    'result-lose': single('rw_st_lose', 16, 128),
    'result-no-bonus': single('rw_st_bonus_disableicon', 216, 32),
    'result-bonus-jewelry': single('bonus_spriteani/accessory/icon_accessory', 42, 32),
    'result-bonus-friends': single('bonus_spriteani/friendship/icon_friendship', 42, 32),
    'result-exp-panel': single('rw_exp_backpanel', 97, 26),
    'result-exp-had': single('rw_exp_curgauge', 93, 22),
    'result-exp-won': single('rw_exp_anigauge', 93, 22),
    'result-exp-lost': single('rw_exp_previewgauge', 93, 22),
    'result-exp-shine': single('rw_exp_frontpanel', 93, 22),
    'medal-damage': single('medal/force/05_01gameresult_order_01', 57, 38),
    'medal-kills': single('medal/kill/05_01gameresult_order_02', 57, 38),
    'medal-assists': single('medal/supply/05_01gameresult_order_03', 57, 38),
  },
  gameinf: {
    'hud-main': single('gui_main_interface', 1024, 128),
    'hud-power': single('gui_powerbar', 500, 24),
    'hud-power-last': single('gui_powerbar_last', 500, 24),
    'hud-power-mark': single('gui_powerbar_guide', 20, 32),
    'hud-health-red': single('gui_hp_bar_red', 82, 82),
    'hud-health-blue': single('gui_hp_bar_blue', 82, 82),
    'hud-stamina': single('gui_weapon_bar', 128, 128),
    'hud-needle': single('gui_angle_arrow', 32, 4),
    'hud-needle-last': single('gui_angle_pastarrow', 32, 4),
    'hud-ground': single('gui_ground_range', 100, 50),
    'aim-arc': single('smallangle/small_angle_bg', 128, 128),
    'aim-line': single('smallangle/small_angle_arrow', 64, 4),
    'wind-arrow': single('wind/04_gamemainwind_01', 128, 64),
    'wind-text': single('wind/gui_wind_windtext', 64, 16),
    'last-wind': single('gui_lastwind_bg', 256, 16),
    'last-wind-text': single('gui_lastwind_text', 64, 16),
    'last-wind-left': single('gui_lastwind_digit', 15, 12, -110, -1),
    'last-wind-right': single('gui_lastwind_digit', 15, 12, -127, -1),
    'item-slot-1': single('gui_itemslot_1p_01', 40, 40),
    'item-slot-2': single('gui_itemslot_1p_02', 40, 40),
    'item-slot-3': single('gui_itemslot_1p_03', 40, 40),
    'item-slot-4': single('gui_itemslot_1p_04_disable', 40, 40),
    'item-glow': single('usableitem/gui_eff_usableitem', 64, 64),
    'special-fire': single('specialweapon/buttonusable/button_effect_01', 64, 64),
    'special-halo': single('specialweapon/buttonusable/button_effect_03', 32, 32),
    'special-arc': single('specialweapon/buttonusable/button_effect_04', 64, 64),
    'team-gauge': single('gui_team_gauge', 64, 64),
    'team-gauge-glass': single('gui_team_gauge_bg', 72, 72),
  },
  turninf: {
    'turn-panel': single('character_turn_background', 172, 146),
    'turn-red': single('character_turn_background_red_bar', 166, 17),
    'turn-blue': single('character_turn_background_blue_bar', 166, 17),
  },
  missionui: {
    'mission-panel': single('missionscore_pannel', 184, 124),
    'mission-clear': single('sprite/mission_text_clear', 256, 64),
    'mission-failed': single('sprite/mission_text_failed', 256, 64),
  },
  option: {
    'option-title': single('fog_tittle', 88, 16),
    'option-header': single('frame', 120, 22, -4, -3),
    'option-body': single('frame', 120, 22, -130, -26),
    'option-field': single('frame', 106, 19, -10, -54),
    'option-line': single('frame', 95, 2, -143, -55),
    'option-button': single('frame', 56, 18, 0, -78),
    'option-knob': single('frame', 36, 18, -5, -100),
    'option-bar': single('frame', 169, 11, -5, -170),
  },
  minimap: {
    'minimap-title': single('minimap_background_frame_02', 70, 13),
    'minimap-background': single('minimap_background', 4, 256),
    'minimap-red-live': single('minimap_redteam_live', 7, 7),
    'minimap-red-ghost': single('minimap_redteam_ghost', 7, 7),
    'minimap-red-me': single('minimap_redteam_me', 13, 13),
    'minimap-red-turn': single('minimap_turnpointer_red', 9, 5),
    'minimap-blue-live': single('minimap_blueteam_live', 7, 7),
    'minimap-blue-ghost': single('minimap_blueteam_ghost', 7, 7),
    'minimap-blue-me': single('minimap_blueteam_me', 13, 13),
    'minimap-blue-turn': single('minimap_turnpointer_blue', 9, 5),
  },
};

const BUTTONS: Record<string, Record<string, string>> = {
  characterstage: {
    'character-previous': 'chs_bt_prev',
    'character-next': 'chs_bt_next',
    'character-ok': 'chs_bt_ok',
    'emotion-love': 'chs_bt_heart',
    'emotion-smile': 'chs_bt_smile',
    'emotion-tears': 'chs_bt_cry',
    'emotion-shock': 'chs_bt_distort',
    'emotion-special': 'chs_bt_special',
  },
  inventory: { 'jewel-box': 'iv_btjewelbox' },
  lobbystage: {
    'quick-join': 'lbs_bt_quickjoin',
    'filter-map': 'lbs_bt_map',
    'filter-type': 'lbs_bt_pvtype',
    'filter-mode': 'lbs_bt_mode',
    'filter-open': 'lbs_bt_combo',
    'room-info': 'lbs_bt_roominfo',
    'team-league': 'lbs_bt_teamleague',
    'create-room': 'lbs_bt_createroom',
    'join-room': 'lbs_bt_join',
    'all-wait': 'lbs_bt_allwait',
    'create-mission': 'lbs_bt_createroom_mission',
    'mode-item': 'lbs_crm_mode_item',
    'mode-notem': 'lbs_crm_mode_notem',
    'mode-captain-item': 'lbs_crm_mode_captainitem',
    'mode-captain-notem': 'lbs_crm_mode_captainnotem',
    yes: 'lbs_crm_bt_ok',
    no: 'lbs_crm_bt_cancel',
  },
  roomstage: {
    ready: 'rms_bt_ready',
    'cancel-ready': 'rms_bt_cancelready',
    start: 'rms_bt_start',
    'select-weapon': 'rms_bt_selectweapon',
    'change-team': 'rms_bt_team_change',
    options: 'rms_bt_changegameopt',
    kick: 'rms_bt_expel',
    invite: 'rms_bt_invite',
    info: 'rms_bt_other_info',
    'previous-difficulty': 'rms_bt_prevdiff',
    'next-difficulty': 'rms_bt_nextdiff',
    volunteer: 'rms_bt_challenge',
    withdraw: 'rms_bt_cancel',
  },
  resultstage: { 'result-card': 'rst_bt_card' },
  shopdialogui: { 'shopping-out': 'uibuycommon/ss_buy_select_out' },
  ranking: {
    'ranking-tab': 'ranking_bt_user',
    'ranking-by': 'ranking_bt_searchcategory',
    'ranking-search': 'ranking_bt_search',
    'ranking-first': 'ranking_button_left2',
    'ranking-previous': 'ranking_button_left',
    'ranking-next': 'ranking_button_right',
    'ranking-last': 'ranking_button_right2',
  },
  mail: {
    'mail-normal': 'mail_bt_normal',
    'mail-love': 'mail_bt_love',
    'mail-battle': 'mail_bt_battle',
    'mail-send': 'mail_bt_send',
    'mail-delete': 'mail_bt_cancel',
    'mail-reply': 'mail_bt_reply',
    'mail-write': 'mail_bt_write',
  },
  soul: {
    'soul-exp-on': 'soulonoff_bt_exp_on',
    'soul-exp-off': 'soulonoff_bt_exp_off',
    'soul-gold-on': 'soulonoff_bt_gold_on',
    'soul-gold-off': 'soulonoff_bt_gold_off',
  },
  bingo: {
    'bingo-delete': 'bingo_bt_del',
    'bingo-use': 'bingo_bt_itemuse01',
    'bingo-reward': 'bingo_bt_reward',
  },
  shopstage: {
    'shop-hot': 'ss_bt_category_hot',
    'shop-game': 'ss_bt_category_game',
    'shop-man': 'ss_bt_man',
    'shop-woman': 'ss_bt_woman',
    'shop-all': 'ss_bt_designer_all',
    'shop-hat': 'ss_bt_subcategory_hat',
    'shop-ear': 'ss_bt_subcategory_ear',
    'shop-glasses': 'ss_bt_subcategory_glasses',
    'shop-other': 'ss_bt_subcategory_etc',
    'shop-bingo': 'ss_bt_subcategory_bingo',
    'shop-ring': 'ss_bt_subcategory_ring',
    'shop-bracelet': 'ss_bt_subcategory_armlet',
    'shop-necklace': 'ss_bt_subcategory_pendent',
    'shop-fashion': 'ss_bt_category_fashion',
    'shop-hair': 'ss_bt_category_hair',
    'shop-beauty': 'ss_bt_category_beauty',
    'shop-accessory': 'ss_bt_category_accessory',
    'previous-page': 'ss_bt_page_left',
    'next-page': 'ss_bt_page_right',
    buy: 'ss_bt_buy_check',
    give: 'ss_bt_present',
    ask: 'ss_bt_ask',
    'get-silver': 'ss_bt_cash',
    'buy-and-wear': 'ss_bt_buy_eq',
    'shop-reset': 'ss_bt_reset',
    'shop-color-1': 'ss_bt_color1',
    'shop-color-2': 'ss_bt_color2',
    'shop-color-3': 'ss_bt_color3',
  },
  option: {
    'option-less': 'scoption_bar_left',
    'option-more': 'scoption_bar_right',
    'option-check': 'scoption_check',
  },
  commonstage: { ok: 'cs_bt_ok', ranking: 'lbs_bt_ranking' },
  chat: {
    'chat-normal': 'chat_bt_normal',
    'chat-whisper': 'chat_bt_whisper',
    'chat-guild': 'chat_bt_guild',
  },
  style: { close: 'button/button_close' },
  minimap: {
    'minimap-larger': 'minimap_button_plus',
    'minimap-smaller': 'minimap_button_minus',
  },
  turninf: { skip: 'tif_button_skip' },
  gameinf: {
    'give-up': 'gui_bt_die',
    quest: 'gui_bt_quest',
    messenger: 'gui_bt_messenger',
  },
  maininterface: {
    'menu-shop': 'mi_bt_shop',
    'menu-bingo': 'mi_bt_bingo',
    'menu-inventory': 'mi_bt_inven',
    'menu-mail': 'mi_bt_mail',
    'menu-diary': 'mi_bt_diary',
    'menu-messenger': 'mi_bt_messenger',
    'menu-option': 'mi_bt_option',
    'menu-help': 'mi_bt_help',
    'menu-channel': 'mi_bt_channel',
    'menu-exit': 'mi_bt_exit',
    'menu-back': 'mi_bt_back',
  },
};

/** With which characters to take, in the order they are drawn in, if not 0 to 9. */
const DIGITS: Record<string, Record<string, string | [source: string, characters: string]>> = {
  turninf: { 'time-red': 'tif_time_number_red', 'time-blue': 'tif_time_number_blue' },
  gameinf: {
    wind: ['wind/gui_wind_number', '0123456789.'],
    'last-wind': ['gui_lastwind_digit', '0123456789.'],
    health: 'gui_digit_hp',
    angle: 'gui_digit_angle',
  },
  common: { money: ['font_money', '0123456789,'], 'guild-points': 'cmn_point_digit' },
  friend: { 'guild-rank': 'guild_rank_digit' },
  lobbystage: { room: 'lbs_font_roomno', 'user-count': 'lbs_font_usercnt' },
  resultwindow: {
    'result-exp': ['rw_font_exp', '0123456789+-'],
    'result-gold': ['rw_font_gold', '0123456789+-'],
    'result-value': 'rw_font_resultvalue',
    'result-percent': ['rw_font_resultvalue', '%'],
  },
  resultstage: { 'result-card': 'rst_digit', countdown: 'rst_count_digit' },
  missionui: {
    'mission-level': 'missionscore_number_level',
    'mission-turn': 'missionscore_number_turn',
    'mission-kill': 'missionscore_number_kill',
    'mission-turns': ['missionscore_number_turn', 'abcdefghij/'],
    'mission-goal': ['missionscore_number_kill', 'abcdefghij/'],
  },
  mapui: { 'damage-red': 'mui_damage_red', 'damage-blue': 'mui_damage_blue' },
};

const fileOf = (files: TFiles, name: string): Buffer => {
  const file = files.get(name);
  if (!file) throw new Error(`${name} is missing from its archive`);
  return file;
};

const readText = (files: TFiles, name: string): string => {
  const file = fileOf(files, name);
  return file.toString(file[0] === 0xff && file[1] === 0xfe ? 'utf16le' : 'utf8');
};

type TBox = { left: number; top: number; width: number; height: number };

/** The interface is PNG, the map pictures are DDS. */
const open = (file: Buffer) => {
  if (file.toString('latin1', 0, 4) !== 'DDS ') return sharp(file);
  const { width, height, pixels } = decodeDds(file);
  return sharp(pixels, { raw: { width, height, channels: 4 } });
};

const cut = (file: Buffer, box?: TBox): Promise<Buffer> =>
  (box ? open(file).extract(box) : open(file)).ensureAlpha().png().toBuffer();

/** By their names in small letters, as scenes do not care for capitals. */
const readTextures = async (files: TFiles): Promise<Map<string, TImage>> => {
  const textures = new Map<string, TImage>();
  for (const [path, file] of files) {
    const extension = extname(path).toLowerCase();
    const name = basename(path, extname(path)).toLowerCase();
    // Where there are both, maps show the DDS.
    if (extension !== '.dds' && (extension !== '.png' || textures.has(name))) continue;
    const { data, info } = await open(file)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    textures.set(name, { width: info.width, height: info.height, pixels: data });
  }
  return textures;
};

type TLayer = { input: Buffer; left: number; top: number };

/** Pieces may stick out of the picture on any side. */
const writePicture = async (
  name: string,
  width: number,
  height: number,
  layers: TLayer[],
): Promise<void> => {
  const margin = Math.max(0, ...layers.flatMap(({ left, top }) => [-left, -top]));
  const sizes = await Promise.all(layers.map(({ input }) => sharp(input).metadata()));
  const right = Math.max(width, ...sizes.map((size, i) => size.width + (layers[i]?.left ?? 0)));
  const bottom = Math.max(height, ...sizes.map((size, i) => size.height + (layers[i]?.top ?? 0)));
  const sheet = await sharp({
    create: {
      width: right + margin,
      height: bottom + margin,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(
      layers.map((layer) => ({
        ...layer,
        left: layer.left + margin,
        top: layer.top + margin,
      })),
    )
    .png()
    .toBuffer();
  await sharp(sheet)
    .extract({ left: margin, top: margin, width, height })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(join(OUTPUT, `${name}.webp`));
};

const convertPictures = async (files: TFiles, pictures: Record<string, TPicture>) => {
  for (const [name, { parts, width, height }] of Object.entries(pictures)) {
    const layers = parts.map(async ([file, left, top]) => ({
      input: await cut(fileOf(files, file)),
      left,
      top,
    }));
    await writePicture(name, width, height, await Promise.all(layers));
  }
};

/** Always four rows: normal, under the mouse, pressed, disabled. */
const convertButtons = async (files: TFiles, buttons: Record<string, string>) => {
  for (const [name, source] of Object.entries(buttons)) {
    const { texture, left, width, height, rows } = parseButton(readText(files, `${source}.xml`));
    // Two of them have their picture under another name, which the layout tells.
    const file = files.get(`${source}.png`) ?? fileOf(files, `${texture}.png`);
    const picture = await sharp(file).metadata();
    const layers = rows.map(async (row, index) => {
      const top = row * height;
      // A few of the sheets end inside the empty edge of their last row.
      const box = {
        left,
        top,
        width: Math.min(width, picture.width - left),
        height: Math.min(height, picture.height - top),
      };
      return { input: await cut(file, box), left: 0, top: index * height };
    });
    const all = await Promise.all(layers);
    await writePicture(`button-${name}`, width, height * rows.length, all);
    console.log(`button ${name}: ${width}x${height}`);
  }
};

/** Each in the middle of a cell as wide as the widest. */
const convertDigits = async (files: TFiles, fonts: (typeof DIGITS)[string]) => {
  for (const [name, font] of Object.entries(fonts)) {
    const [source, characters] = typeof font === 'string' ? [font, '0123456789'] : font;
    const { top, bottom, glyphs } = parseDigits(readText(files, `${source}.xml`));
    const digits = Array.from(characters, (wanted) => {
      const glyph = glyphs.find(({ character }) => character === wanted);
      if (!glyph) throw new Error(`${source} has no ${wanted}`);
      return glyph;
    });
    const width = Math.max(...digits.map(({ left, right }) => right - left));
    const height = bottom - top;
    const file = fileOf(files, `${source}.png`);
    const layers = digits.map(async ({ left, right }, index) => ({
      input: await cut(file, { left, top, width: right - left, height }),
      left: index * width + Math.floor((width - right + left) / 2),
      top: 0,
    }));
    await writePicture(`digits-${name}`, width * digits.length, height, await Promise.all(layers));
    console.log(
      `digits ${name}: ${width}x${height}, ${digits.map(({ left, right }) => right - left).join(', ')}`,
    );
  }
};

const MAP_PICTURE = { left: 0, top: 0, width: 299, height: 111 };
const MAP_NAME = { left: 0, top: 0, width: 114, height: 28 };

/** These have no picture in the client, so they get a part of their scene, as the others show. */
const MISSING_PICTURES: Record<string, TMapView> = {
  horrorbeach: { x: 0, y: 500, top: 350 },
  oing: { x: 1000, y: 200, top: 150 },
};

const drawMissingPictures = async () => {
  const folder = join(OUTPUT, 'maps');
  await mkdir(folder, { recursive: true });
  for (const [id, view] of Object.entries(MISSING_PICTURES)) {
    const files = await readArchive(`map/${id}`);
    const { scene } = parseMapScene(id, fileOf(files, 'map.0m'));
    const picture = await drawMapPicture(scene, await readTextures(files), view, MAP_PICTURE);
    await writeFile(join(folder, `${id}-picture.webp`), picture);
  }
};

const convertMapIcons = async () => {
  const folder = join(OUTPUT, 'maps');
  await mkdir(folder, { recursive: true });
  const files = await readArchive('map/mapicon');
  for (const [path, file] of files) {
    const name = basename(path, extname(path));
    const isName = name.startsWith('lobbyicon_');
    if (!isName && !name.startsWith('mapicon_enable_')) continue;
    // Maps that never got a name have an empty square instead.
    if (isName && decodeDds(file).width < MAP_NAME.width) continue;
    const id = name.replace(/^(lobbyicon|mapicon_enable)_/, '');
    // Its plate says "all random".
    if (isName && id === 'oing') continue;
    await sharp(await cut(file, isName ? MAP_NAME : MAP_PICTURE))
      .webp({ quality: 92 })
      .toFile(join(folder, `${id}-${isName ? 'name' : 'picture'}.webp`));
  }
};

/** Named like the pictures of maps, as a mission is chosen in the place of one. */
const convertMissionIcons = async () => {
  const folder = join(OUTPUT, 'maps');
  await mkdir(folder, { recursive: true });
  const files = await readArchive('mission/mission_missionicon');
  const kinds = {
    picture: ['enableicon', MAP_PICTURE],
    name: ['lobbyicon', MAP_NAME],
    poster: ['mainicon', { left: 0, top: 0, width: 461, height: 442 }],
  } as const;
  for (const id of ['scarecrow1', 'scarecrow2']) {
    for (const [kind, [source, box]] of Object.entries(kinds)) {
      await sharp(await cut(fileOf(files, `${source}/${id}_${source}.png`), box))
        .webp({ quality: 92 })
        .toFile(join(folder, `${id}-${kind}.webp`));
    }
  }
};

/** What scarecrows say: when, how likely in percent, and how many at once at most. By level. */
const convertSpeech = async () => {
  const folder = join(OUTPUT, '../missions');
  await mkdir(folder, { recursive: true });
  for (const id of ['scarecrow1', 'scarecrow2']) {
    const xml = readText(await readArchive(`mission/mission_${id}`), 'mission.xml');
    const levels = xml.match(/<level>[\s\S]*?<\/level>/g) ?? [];
    const lines = levels.map((level) =>
      Array.from(
        level.matchAll(/<say cond="(\w+)" max="(\d+)" rat="(\d+)" msg="([^"]*)"/g),
        ([, when, max, rate, text]) => ({ when, max: Number(max), rate: Number(rate), text }),
      ),
    );
    await writeFile(join(folder, `${id}.json`), JSON.stringify(lines));
    console.log(`speech ${id}: ${lines.map((level) => level.length).join(' + ')} lines`);
  }
};

/** What lies around the menus: the leather of the login's notebook, and its gold corner. */
const LEATHER = { left: 84, top: 360, width: 310, height: 320 };
const LEATHER_CORNER = { left: 874, top: 0, width: 150, height: 150 };

const convertLeather = async () => {
  const cover = await sharp(join(OUTPUT, 'bg-login.webp')).png().toBuffer();
  const leather = await cut(cover, LEATHER);
  const { width, height } = LEATHER;
  // Mirrored both ways, so that it repeats without a seam.
  await writePicture('leather', width * 2, height * 2, [
    { input: leather, left: 0, top: 0 },
    { input: await sharp(leather).flop().toBuffer(), left: width, top: 0 },
    { input: await sharp(leather).flip().toBuffer(), left: 0, top: height },
    { input: await sharp(leather).flip().flop().toBuffer(), left: width, top: height },
  ]);
  // Fades into the leather below it on its two inner sides.
  const fade = (x: number, y: number) => {
    const input = Buffer.from(
      `<svg width="150" height="150"><linearGradient id="fade" x1="${x}" y1="${y}" x2="0" y2="0"><stop offset="0" stop-opacity="${x}"/><stop offset="${x ? 0.4 : 0.6}"/><stop offset="1" stop-opacity="${y}"/></linearGradient><rect width="150" height="150" fill="url(#fade)"/></svg>`,
    );
    return { input, blend: 'dest-in' as const };
  };
  const corner = await sharp(await cut(cover, LEATHER_CORNER))
    .composite([fade(1, 0), fade(0, 1)])
    .png()
    .toBuffer();
  await writePicture('leather-corner', 150, 150, [{ input: corner, left: 0, top: 0 }]);
};

/** Around the figure on the login's cover. */
const FIGURE = { left: 384, top: 362, width: 296, height: 324 };
const SEAM_GAP = 4;

/** That figure filled with the colours of the logo, for showing how far the loading is. */
const convertFigure = async () => {
  const { width, height } = FIGURE;
  const pixels = await sharp(join(OUTPUT, 'bg-login.webp'))
    .extract(FIGURE)
    .removeAlpha()
    .raw()
    .toBuffer();
  /** Spreads from `starts` to neighbours that are not blocked, for at most so many steps. */
  const flood = (starts: number[], isBlocked: (at: number) => boolean, steps = Infinity) => {
    const reached = new Set(starts);
    let edge = starts;
    for (let step = 0; step < steps && edge.length > 0; step++) {
      const next: number[] = [];
      for (const at of edge) {
        const x = at % width;
        const around = [at - width, at + width];
        if (x > 0) around.push(at - 1);
        if (x < width - 1) around.push(at + 1);
        for (const to of around) {
          if (to < 0 || to >= width * height || reached.has(to) || isBlocked(to)) continue;
          reached.add(to);
          next.push(to);
        }
      }
      edge = next;
    }
    return reached;
  };
  // Its seam is bright orange, unlike all of the leather around it.
  const seam: number[] = [];
  for (let at = 0; at < width * height; at++) {
    const [red = 0, , blue = 0] = pixels.subarray(at * 3, at * 3 + 3);
    if (red > 160 && red - blue > 100) seam.push(at);
  }
  const stitches = new Set(seam);
  // Thick enough to close the gaps between its stitches, the outside ends at it, and then goes
  // on to the stitches themselves. What is left in one piece around the middle is the figure.
  const wall = flood(seam, () => false, SEAM_GAP);
  const far = flood([0], (at) => wall.has(at));
  const outside = flood([...far], (at) => stitches.has(at), SEAM_GAP);
  const figure = flood([width * (height >> 1) + (width >> 1)], (at) => outside.has(at));
  const filled = Buffer.alloc(width * height * 4);
  for (let at = 0; at < width * height; at++) {
    const depth = Math.floor(at / width) / height;
    // The leather's grain stays.
    const grain = Math.min(1.15, 0.72 + (pixels[at * 3] ?? 0) / 170);
    filled[at * 4] = Math.min(255, (225 + 30 * depth) * grain);
    filled[at * 4 + 1] = Math.min(255, (72 + 135 * depth) * grain);
    filled[at * 4 + 2] = Math.min(255, (22 + 40 * depth) * grain);
    filled[at * 4 + 3] = figure.has(at) ? 255 : 0;
  }
  await sharp(filled, { raw: { width, height, channels: 4 } })
    .webp({ quality: 92, alphaQuality: 100 })
    .toFile(join(OUTPUT, 'login-figure.webp'));
};

const convertGauges = async (files: TFiles) => {
  for (const [path, file] of files) {
    const id = /^swd_gauge_(\w+)\.png$/.exec(path)?.[1];
    if (!id) continue;
    const { width, height } = await sharp(file).metadata();
    await writePicture(`gauge-${id}`, width, height, [{ input: await cut(file), left: 0, top: 0 }]);
  }
};

/** The badges of level 1 to the last that has one, side by side, and then the one for the rest. */
const LAST_BADGE = 102;
/** The scenes start at the badge's corner, and the wings of the high levels stick out. */
const BADGE = { left: -16, top: -16, width: 72, height: 60 };
const BADGE_CANVAS = 128;

/** Milliseconds: what the original's changes of them are a multiple of. */
const BADGE_STEP = 50;

const getLength = (node: TSceneNode): number =>
  Math.max(
    0,
    ...[node.frames, node.move, node.turn, node.alpha, node.scale].map(
      (track) => track?.duration ?? 0,
    ),
    ...node.children.map(getLength),
  );

/** Each badge as an animated picture, and all of them side by side as they are at first. */
const convertLevels = async () => {
  const files = await readArchive('ui/ui_level');
  const textures = await readTextures(files);
  const names = Array.from({ length: LAST_BADGE }, (_, index) =>
    String(index + 1).padStart(3, '0'),
  );
  const folder = join(OUTPUT, 'levels');
  await mkdir(folder, { recursive: true });
  const layers = [...names, '_default'].map(async (name, index) => {
    const scene = parseScene(fileOf(files, `level${name}.0m`));
    const frames: Buffer[] = [];
    const starts: number[] = [];
    const length = Math.max(getLength(scene), BADGE_STEP);
    for (let time = 0; time < length; time += BADGE_STEP) {
      const quads = collectQuads(scene, time);
      const { width, height, pixels } = renderQuads(quads, BADGE_CANVAS, textures);
      const frame = await sharp(pixels, { raw: { width, height, channels: 4 } })
        .extract({ ...BADGE, left: width / 2 + BADGE.left, top: height / 2 + BADGE.top })
        .png()
        .toBuffer();
      if (frames.at(-1)?.equals(frame)) continue;
      frames.push(frame);
      starts.push(time);
    }
    const delay = starts.map((start, i) => (starts[i + 1] ?? length) - start);
    await sharp(frames, { join: { animated: true } })
      .webp({ quality: 90, delay, loop: 0 })
      .toFile(join(folder, `${index + 1}.webp`));
    const [input = Buffer.alloc(0)] = frames;
    return { input, left: index * BADGE.width, top: 0 };
  });
  const all = await Promise.all(layers);
  await writePicture('levels', all.length * BADGE.width, BADGE.height, all);
};

await mkdir(OUTPUT, { recursive: true });
const archives = new Set([PICTURES, BUTTONS, DIGITS].flatMap((group) => Object.keys(group)));
await Promise.all([
  convertMapIcons(),
  drawMissingPictures(),
  convertMissionIcons(),
  convertSpeech(),
  convertLevels(),
  ...[...archives].map(async (archive) => {
    const files = await readArchive(`ui/ui_${archive}`);
    await convertPictures(files, PICTURES[archive] ?? {});
    await convertButtons(files, BUTTONS[archive] ?? {});
    await convertDigits(files, DIGITS[archive] ?? {});
    if (archive === 'selectweapon') await convertGauges(files);
    if (archive === 'style') {
      await writeFile(join(OUTPUT, 'font.ttf'), fileOf(files, 'font/raycity.ttf'));
    }
  }),
]);
// Made from the converted picture of the login.
await convertLeather();
await convertFigure();

/** What the client loads before its first screen: all but the badges that move and the maps' pictures. */
const names = (await readdir(OUTPUT, { recursive: true }))
  .map((name) => name.replaceAll('\\', '/'))
  .filter((name) => /^([^/]+|maps\/.+-name)\.webp$/.test(name))
  .map((name) => name.slice(0, -'.webp'.length));
await writeFile(join(OUTPUT, 'index.json'), JSON.stringify(names));
