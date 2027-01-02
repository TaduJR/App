import EmojiPickerButton from '@components/EmojiPicker/EmojiPickerButton';

import useResponsiveLayout from '@hooks/useResponsiveLayout';
import useThemeStyles from '@hooks/useThemeStyles';

import DomUtils from '@libs/DomUtils';
import navigationRef from '@libs/Navigation/navigationRef';

import {hideEmojiPicker, isActive as isActiveEmojiPickerAction} from '@userActions/EmojiPickerAction';

import CONST from '@src/CONST';

import {useNavigation} from '@react-navigation/native';
import React, {useEffect} from 'react';

import {useComposerMeta, useComposerSendState, useComposerState} from './ComposerContext';

function ComposerEmojiPicker() {
    const {reportID} = useComposerState();
    const styles = useThemeStyles();
    const navigation = useNavigation();

    const {isInLandscapeMode} = useResponsiveLayout();
    const {composerRef} = useComposerMeta();
    const {isBlockedFromConcierge} = useComposerSendState();

    const chatItemComposeSecondaryRowHeight = styles.chatItemComposeSecondaryRow.height + styles.chatItemComposeSecondaryRow.marginTop + styles.chatItemComposeSecondaryRow.marginBottom;
    const reportActionComposeHeight = styles.chatItemComposeBox.minHeight + chatItemComposeSecondaryRowHeight;
    const emojiOffsetWithComposeBox = (styles.chatItemComposeBox.minHeight - styles.chatItemEmojiButton.height) / 2;
    const emojiShiftVertical = reportActionComposeHeight - emojiOffsetWithComposeBox - CONST.MENU_POSITION_REPORT_ACTION_COMPOSE_BOTTOM;

    // Hide emoji picker on unmount, when switching reports, or when its button goes away on rotating a phone to landscape
    useEffect(
        () => () => {
            if (!isActiveEmojiPickerAction(reportID)) {
                return;
            }
            hideEmojiPicker();
        },
        [reportID, isInLandscapeMode],
    );

    // A phone in landscape leaves the picker room for about two rows of emoji, and the keyboard has its own emojis
    if (isInLandscapeMode) {
        return null;
    }

    return (
        <EmojiPickerButton
            isDisabled={isBlockedFromConcierge}
            onModalHide={() => {
                const activeElementId = DomUtils.getActiveElement()?.id;
                if (activeElementId === CONST.COMPOSER.NATIVE_ID || activeElementId === CONST.EMOJI_PICKER_BUTTON_NATIVE_ID) {
                    return;
                }
                // A navigation that closed the picker starts after this callback, so whether the user left is only known when the delayed focus lands.
                // The side panel is not a screen and always counts as focused, so the route is compared too.
                const routeKey = navigationRef.getCurrentRoute()?.key;
                composerRef.current?.focus(true, undefined, false, () => navigation.isFocused() && navigationRef.getCurrentRoute()?.key === routeKey);
            }}
            onEmojiSelected={(...args) => composerRef.current?.replaceSelectionWithText(...args)}
            emojiPickerID={reportID}
            shiftVertical={emojiShiftVertical}
        />
    );
}

export default ComposerEmojiPicker;
