import {act, render, screen, waitFor} from '@testing-library/react-native';

import useResponsiveLayout from '@hooks/useResponsiveLayout';
import type ResponsiveLayoutResult from '@hooks/useResponsiveLayout/types';

import focusComposerWithDelay from '@libs/focusComposerWithDelay';
import type {InputType, Selection} from '@libs/focusComposerWithDelay/types';
import navigationRef from '@libs/Navigation/navigationRef';

import ComposerEmojiPicker from '@pages/inbox/report/ReportActionCompose/ComposerEmojiPicker';

import {hideEmojiPicker, isActive} from '@userActions/EmojiPickerAction';

import SCREENS from '@src/SCREENS';

import type ReactNative from 'react-native';

import React from 'react';

import createMock from '../utils/createMock';

const MOCK_EMOJI_PICKER_BUTTON_TEST_ID = 'EmojiPickerButton';

jest.mock('@hooks/useResponsiveLayout', () => jest.fn());
const mockedUseResponsiveLayout = jest.mocked(useResponsiveLayout);

const mockIsScreenFocused = jest.fn(() => true);
jest.mock('@react-navigation/native', () => ({
    ...jest.requireActual<Record<string, unknown>>('@react-navigation/native'),
    useNavigation: () => ({isFocused: mockIsScreenFocused}),
}));

let mockHidePicker: (() => void) | undefined;
jest.mock('@components/EmojiPicker/EmojiPickerButton', () => {
    const {View: MockView} = jest.requireActual<typeof ReactNative>('react-native');
    function MockEmojiPickerButton({onModalHide}: {onModalHide: () => void}) {
        mockHidePicker = onModalHide;
        return <MockView testID={MOCK_EMOJI_PICKER_BUTTON_TEST_ID} />;
    }
    return MockEmojiPickerButton;
});

const mockComposerInput = {focus: jest.fn(), isFocused: () => false};
function mockFocusComposer(shouldDelay?: boolean, selection?: Selection, forceKeyboard?: boolean, isFocusStillNeeded?: () => boolean) {
    focusComposerWithDelay(createMock<InputType>(mockComposerInput), 0, isFocusStillNeeded)(shouldDelay, selection, forceKeyboard);
}

jest.mock('@pages/inbox/report/ReportActionCompose/ComposerContext', () => ({
    useComposerState: () => ({reportID: '1'}),
    useComposerMeta: () => ({
        composerRef: {
            current: {
                focus: (...args: Parameters<typeof mockFocusComposer>) => mockFocusComposer(...args),
            },
        },
    }),
    useComposerSendState: () => ({isBlockedFromConcierge: false}),
}));

jest.mock('@userActions/EmojiPickerAction', () => ({
    hideEmojiPicker: jest.fn(),
    isActive: jest.fn(() => false),
    isEmojiPickerVisible: jest.fn(() => false),
}));

function mockLandscapeMode(isInLandscapeMode: boolean) {
    mockedUseResponsiveLayout.mockReturnValue(createMock<ResponsiveLayoutResult>({isInLandscapeMode}));
}

/** Waits past the delayed focus, which is one timer behind a few promises */
function waitForDelayedFocus() {
    return act(async () => {
        await new Promise((resolve) => {
            setTimeout(resolve, 50);
        });
    });
}

describe('ComposerEmojiPicker', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockIsScreenFocused.mockReturnValue(true);
    });

    it('gives the composer focus back after the picker closes', async () => {
        // Given the picker was opened from the composer
        mockLandscapeMode(false);
        render(<ComposerEmojiPicker />);

        // When the picker closes and the report stays on screen
        mockHidePicker?.();

        // Then the user can go on typing
        await waitFor(() => expect(mockComposerInput.focus).toHaveBeenCalledTimes(1));
    });

    it('leaves the focus alone when a navigation closed the picker', async () => {
        // Given the picker was opened from the composer
        mockLandscapeMode(false);
        render(<ComposerEmojiPicker />);

        // When the picker closes and the report is left right after that, before the delayed focus lands
        mockHidePicker?.();
        mockIsScreenFocused.mockReturnValue(false);
        await waitForDelayedFocus();

        // Then the composer does not take the focus from the page that opened
        expect(mockComposerInput.focus).not.toHaveBeenCalled();
    });

    it('leaves the focus alone when a navigation closed the picker of the side panel', async () => {
        // Given the picker was opened from the composer in the side panel, which is not a screen and always counts as focused
        mockLandscapeMode(false);
        const getCurrentRoute = jest.spyOn(navigationRef, 'getCurrentRoute').mockReturnValue({key: 'home', name: SCREENS.HOME});
        render(<ComposerEmojiPicker />);

        // When the picker closes and a shortcut opens another page right after that
        mockHidePicker?.();
        getCurrentRoute.mockReturnValue({key: 'shortcuts', name: SCREENS.SETTINGS.DYNAMIC_KEYBOARD_SHORTCUTS});
        await waitForDelayedFocus();

        // Then the composer does not take the focus from the page that opened
        expect(mockComposerInput.focus).not.toHaveBeenCalled();
        getCurrentRoute.mockRestore();
    });

    it('shows the emoji picker button outside of phone landscape', () => {
        // Given a portrait phone, or a tablet or desktop in any orientation, where the picker has room for its emoji
        mockLandscapeMode(false);

        // When the composer renders its emoji picker
        render(<ComposerEmojiPicker />);

        // Then the button is shown, so the picker can be opened
        expect(screen.getByTestId(MOCK_EMOJI_PICKER_BUTTON_TEST_ID)).toBeOnTheScreen();
    });

    it('hides the emoji picker button on a phone in landscape', () => {
        // Given a phone in landscape, where the picker would only fit about two rows of emoji
        mockLandscapeMode(true);

        // When the composer renders its emoji picker
        render(<ComposerEmojiPicker />);

        // Then the button is left out, and the keyboard's own emojis are used instead
        expect(screen.queryByTestId(MOCK_EMOJI_PICKER_BUTTON_TEST_ID)).not.toBeOnTheScreen();
    });

    it('closes an open emoji picker when the phone rotates to landscape', () => {
        // Given the picker is open on a phone in portrait
        mockLandscapeMode(false);
        jest.mocked(isActive).mockReturnValue(true);
        const {rerender} = render(<ComposerEmojiPicker />);

        // When the phone rotates to landscape and the button goes away
        mockLandscapeMode(true);
        rerender(<ComposerEmojiPicker />);

        // Then the picker is closed, because it would be left open with no button to anchor it
        expect(hideEmojiPicker).toHaveBeenCalledTimes(1);
        expect(screen.queryByTestId(MOCK_EMOJI_PICKER_BUTTON_TEST_ID)).not.toBeOnTheScreen();
    });
});
