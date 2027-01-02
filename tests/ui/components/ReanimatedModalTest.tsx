import {fireEvent, render, screen} from '@testing-library/react-native';

import {LocaleContextProvider} from '@components/LocaleContextProvider';
import ReanimatedModal from '@components/Modal/ReanimatedModal';
import type ReanimatedModalProps from '@components/Modal/ReanimatedModal/types';
import Text from '@components/Text';

import * as getPlatformModule from '@libs/getPlatform';

import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';

import React from 'react';

import type * as MockReanimatedModalModule from '../../utils/mockReanimatedModal';

import {finishModalMotion, holdModalMotion, releaseModalMotion} from '../../utils/mockReanimatedModal';
import {translateLocal} from '../../utils/TestHelper';
import waitForBatchedUpdatesWithAct from '../../utils/waitForBatchedUpdatesWithAct';

jest.mock('@components/Modal/ReanimatedModal', () => {
    const {default: MockReanimatedModal} = jest.requireActual<typeof MockReanimatedModalModule>('../../utils/mockReanimatedModal');
    return MockReanimatedModal;
});

const CONTENT = 'Modal content';

function setup(modalProps: Partial<ReanimatedModalProps> = {}) {
    const calls: string[] = [];
    const getModal = (isVisible: boolean) => (
        <ReanimatedModal
            isVisible={isVisible}
            onModalWillShow={() => calls.push('will show')}
            onModalShow={() => calls.push('show')}
            onModalWillHide={() => calls.push('will hide')}
            onDismiss={() => calls.push('dismiss')}
            onModalHide={() => calls.push('hide')}
            onBackButtonPress={() => calls.push('close request')}
            onBackdropPress={() => calls.push('backdrop press')}
            {...modalProps}
        >
            <Text>{CONTENT}</Text>
        </ReanimatedModal>
    );
    const {rerender, unmount} = render(getModal(true), {wrapper: LocaleContextProvider});
    return {calls, unmount, show: () => rerender(getModal(true)), hide: () => rerender(getModal(false))};
}

describe('ReanimatedModal', () => {
    beforeAll(() => IntlStore.load(CONST.LOCALES.EN));

    afterEach(() => {
        releaseModalMotion();
        jest.restoreAllMocks();
    });

    it('reports every step of opening and closing, in order', async () => {
        // Given a modal that has finished opening
        const {calls, hide} = setup();
        await waitForBatchedUpdatesWithAct();
        expect(screen.getByText(CONTENT)).toBeOnTheScreen();
        expect(calls).toEqual(['will show', 'show']);

        // When its owner closes it
        hide();
        await waitForBatchedUpdatesWithAct();

        // Then the hide callback comes last, because callers open the next modal from it and two native modals cannot overlap
        expect(calls).toEqual(['will show', 'show', 'will hide', 'dismiss', 'hide']);
        expect(screen.queryByText(CONTENT)).not.toBeOnTheScreen();
    });

    it('reports on Android that it is hidden without a dismiss event', async () => {
        // Given an open modal on Android, where React Native never reports that its window was dismissed
        jest.spyOn(getPlatformModule, 'default').mockReturnValue(CONST.PLATFORM.ANDROID);
        const {calls, hide} = setup();
        await waitForBatchedUpdatesWithAct();

        // When its owner closes it
        hide();
        await waitForBatchedUpdatesWithAct();

        // Then the end of the animation reports the hide, or callers would wait for it forever
        expect(calls).toEqual(['will show', 'show', 'will hide', 'hide']);
    });

    it('opens again after it was closed', async () => {
        // Given a modal that was opened and closed once
        const {calls, show, hide} = setup();
        await waitForBatchedUpdatesWithAct();
        hide();
        await waitForBatchedUpdatesWithAct();
        calls.length = 0;

        // When its owner shows it again
        show();
        await waitForBatchedUpdatesWithAct();

        // Then it goes through the whole opening again, because owners keep a closed modal mounted
        expect(calls).toEqual(['will show', 'show']);
        expect(screen.getByText(CONTENT)).toBeOnTheScreen();
    });

    it('waits for the opening to end before it closes', () => {
        // Given a modal that is still opening
        holdModalMotion();
        const {calls, hide} = setup();
        expect(calls).toEqual(['will show']);

        // When its owner closes it before the opening has ended
        hide();

        // Then it stays until the opening ends, because the closing starts from the open position
        expect(calls).toEqual(['will show']);
        expect(screen.getByText(CONTENT)).toBeOnTheScreen();
        finishModalMotion();
        expect(calls).toEqual(['will show', 'show', 'will hide']);

        // And only the end of the closing reports that it is hidden
        finishModalMotion();
        expect(calls).toEqual(['will show', 'show', 'will hide', 'dismiss', 'hide']);
    });

    it('passes on a close request and a backdrop press without closing by itself', async () => {
        // Given an open modal
        const {calls} = setup();
        await waitForBatchedUpdatesWithAct();
        calls.length = 0;

        // When the system asks to close it and the user presses beside it
        fireEvent(screen.getByText(CONTENT), 'requestClose');
        fireEvent(screen.getByLabelText(translateLocal('modal.backdropLabel')), 'pressIn');
        await waitForBatchedUpdatesWithAct();

        // Then the owner decides, because it may refuse to close
        expect(calls).toEqual(['close request', 'backdrop press']);
        expect(screen.getByText(CONTENT)).toBeOnTheScreen();
    });

    it('ignores a close request while it opens when it was told to', () => {
        // Given a modal that is still opening and must not be closed during that time
        holdModalMotion();
        const {calls} = setup({shouldIgnoreBackHandlerDuringTransition: true});

        // When the system asks to close it, first during the opening and then after it
        fireEvent(screen.getByText(CONTENT), 'requestClose');
        finishModalMotion();
        fireEvent(screen.getByText(CONTENT), 'requestClose');

        // Then only the second request reaches the owner
        expect(calls).toEqual(['will show', 'show', 'close request']);
    });

    it('reports nothing on Android after it was removed while open', async () => {
        // Given an open modal on Android, where the end of the closing animation is what reports the hide
        jest.spyOn(getPlatformModule, 'default').mockReturnValue(CONST.PLATFORM.ANDROID);
        const {calls, unmount} = setup();
        await waitForBatchedUpdatesWithAct();
        calls.length = 0;

        // When its owner is removed, which skips the closing animation
        unmount();
        await waitForBatchedUpdatesWithAct();

        // Then it reports nothing, because BaseModal reports the hide for a modal that is removed
        expect(calls).toEqual([]);
    });
});
