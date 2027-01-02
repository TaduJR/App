import {act, fireEvent, render, screen} from '@testing-library/react-native';

import BulkActionStatusManager from '@components/BulkActionStatusManager';
import ConnectToMergeFlow from '@components/ConnectToMergeFlow/index.native';
import ExportDownloadStatusModal from '@components/ExportDownloadStatusModal';
import ConfirmModalWrapper from '@components/Modal/Global/ConfirmModalWrapper';
import FileDownloadModalWrapper from '@components/Modal/Global/FileDownloadModalWrapper';
import Popover from '@components/Popover/index.web';
import PopoverWithoutOverlay from '@components/PopoverWithoutOverlay/index.web';

import type {CustomEvent} from '@libs/CustomEventUtils';

import {close, closeTop, setCloseModal} from '@userActions/Modal';

import CONST from '@src/CONST';
import ONYXKEYS from '@src/ONYXKEYS';

import type ReactNative from 'react-native';

import React from 'react';
import {View} from 'react-native';
import Onyx from 'react-native-onyx';

import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

const EXPORT_ID = 'export-1';
const BULK_ACTION_ID = 'bulk-action-1';
const MAIN_WEB_VIEW_URL = 'https://example.com/merge';
const POPUP_URL = 'https://example.com/popup';

jest.mock('@hooks/useLocalize', () => jest.fn(() => ({translate: (key: string) => key})));
jest.mock('@components/Modal/ReanimatedModal', () => jest.requireActual<Record<string, unknown>>('../utils/mockReanimatedModal'));
jest.mock('@components/PopoverWithoutOverlay', () => jest.requireActual<Record<string, unknown>>('@components/PopoverWithoutOverlay/index.web'));
jest.mock('@libs/Navigation/Navigation', () => ({
    isNavigationReady: () => Promise.resolve(),
    isTopmostRouteModalScreen: () => false,
    getActiveRouteWithoutParams: () => '',
}));
jest.mock('@userActions/Link', () => ({
    ...jest.requireActual<Record<string, unknown>>('@userActions/Link'),
    getShortLivedAuthTokenURL: () => Promise.resolve('https://example.com/merge'),
}));
jest.mock('react-native-webview', () => {
    const {View: MockView} = jest.requireActual<typeof ReactNative>('react-native');
    function WebView({source, ...props}: {source: {uri: string}}) {
        return (
            <MockView
                {...props}
                testID={source.uri}
            />
        );
    }
    return {WebView};
});

/** Presses Escape on the web, or the Android back button. Both end in `closeTop` for a modal. `PopoverProvider` closes a popover without an overlay itself. */
async function pressEscape() {
    await act(async () => {
        closeTop();
        await waitForBatchedUpdates();
    });
}

async function renderAndSettle(element: React.ReactElement) {
    const view = render(element);
    await act(waitForBatchedUpdates);
    return view;
}

function renderConfirmation(onConfirm: () => Promise<string | void>) {
    return renderAndSettle(
        <ConfirmModalWrapper
            closeModal={jest.fn()}
            resolveModal={jest.fn()}
            title="Remove member?"
            confirmText="Remove"
            cancelText="Cancel"
            onConfirm={onConfirm}
        />,
    );
}

describe('A modal that refuses to close', () => {
    const closeModalBelow = jest.fn();
    let removeModalBelow: () => void;

    beforeAll(() => {
        Onyx.init({keys: ONYXKEYS});
    });

    beforeEach(async () => {
        jest.clearAllMocks();
        await Onyx.clear();
        removeModalBelow = setCloseModal(closeModalBelow);
    });

    afterEach(() => {
        removeModalBelow();
    });

    it('is asked again by the next Escape, before the modal below it', () => {
        // Given a modal that refuses the first request, open above another one
        let isBusy = true;
        const requestClose = jest.fn((event?: CustomEvent) => {
            if (!isBusy) {
                return;
            }
            event?.preventDefault();
        });
        const removeModal = setCloseModal(requestClose);

        // When Escape is pressed while it is busy, and again when it is not
        closeTop();
        isBusy = false;
        closeTop();

        // Then both requests reach it, because it was still the modal on top
        expect(requestClose).toHaveBeenCalledTimes(2);
        expect(closeModalBelow).not.toHaveBeenCalled();
        removeModal();
    });

    it('keeps its place when another modal opens while it is being asked', () => {
        // Given a modal that opens a warning above itself and refuses
        const closeWarning = jest.fn();
        const removers: Array<() => void> = [];
        const requestClose = jest.fn((event?: CustomEvent) => {
            removers.push(setCloseModal(closeWarning));
            event?.preventDefault();
        });
        removers.push(setCloseModal(requestClose));

        // When Escape is pressed twice
        closeTop();
        closeTop();

        // Then the second press closes the warning, because it is above the modal that refused
        expect(requestClose).toHaveBeenCalledTimes(1);
        expect(closeWarning).toHaveBeenCalledTimes(1);

        // Then the modal that refused is next, and not the one below it
        closeTop();
        expect(requestClose).toHaveBeenCalledTimes(2);
        expect(closeModalBelow).not.toHaveBeenCalled();
        for (const remove of removers) {
            remove();
        }
    });

    it('holds back an action that waits for it to close', async () => {
        // Given a confirmation whose request is still running, with no other modal open
        removeModalBelow();
        await renderConfirmation(() => new Promise(() => {}));
        fireEvent.press(screen.getByText('Remove'));
        const openReport = jest.fn();

        // When a notification is clicked twice, which closes the modal before it opens the report
        await act(async () => {
            close(openReport);
            close(openReport);
            await waitForBatchedUpdates();
        });

        // Then the report does not open under the confirmation
        expect(openReport).not.toHaveBeenCalled();
    });

    it('closes a confirmation with Escape after its request failed', async () => {
        // Given a confirmation whose request is still running
        const request = Promise.withResolvers<string>();
        await renderConfirmation(() => request.promise);
        fireEvent.press(screen.getByText('Remove'));

        // When Escape is pressed too early, and again after the request failed
        await pressEscape();
        expect(screen.getByText('Remove member?')).toBeOnTheScreen();
        await act(async () => {
            request.resolve('Unable to remove member');
            await waitForBatchedUpdates();
        });
        expect(screen.getByText('Unable to remove member')).toBeOnTheScreen();
        await pressEscape();

        // Then the confirmation closes, and the modal below it was never asked
        expect(screen.queryByText('Unable to remove member')).not.toBeOnTheScreen();
        expect(closeModalBelow).not.toHaveBeenCalled();
    });

    it.each([
        [
            'an export that is being prepared',
            'exportDownload.preparingTitle',
            async () => {
                await Onyx.set(`${ONYXKEYS.COLLECTION.EXPORT_DOWNLOAD}${EXPORT_ID}`, {state: CONST.EXPORT_DOWNLOAD.STATE.PREPARING});
                return (
                    <ExportDownloadStatusModal
                        exportID={EXPORT_ID}
                        isVisible
                        onClose={jest.fn()}
                    />
                );
            },
        ],
        [
            'a bulk action that is running',
            'bulkAction.approvingTitle',
            async () => {
                await Onyx.set(`${ONYXKEYS.COLLECTION.BULK_ACTION}${BULK_ACTION_ID}`, {state: CONST.BULK_ACTION.STATE.RUNNING, action: CONST.SEARCH.BULK_ACTION_TYPES.APPROVE});
                return <BulkActionStatusManager />;
            },
        ],
        [
            'a file that is being generated',
            'Generating',
            async () => (
                <FileDownloadModalWrapper
                    closeModal={jest.fn()}
                    resolveModal={jest.fn()}
                    title="Generating"
                    status={CONST.FILE_DOWNLOAD_STATUS.GENERATING}
                    message="message"
                    onDownload={jest.fn()}
                    shouldPreventDismissWhileGenerating
                />
            ),
        ],
    ])('does not pass Escape to the modal below it for %s', async (name, title, getElement) => {
        // Given a modal that has to stay open until its work is done, above another modal
        await renderAndSettle(await getElement());
        expect(screen.getByText(title)).toBeOnTheScreen();

        // When Escape is pressed twice
        await pressEscape();
        await pressEscape();

        // Then it stays open and the modal below it is not closed behind it
        expect(screen.getByText(title)).toBeOnTheScreen();
        expect(closeModalBelow).not.toHaveBeenCalled();
    });

    it('stays open when the back button only closes its popup window', async () => {
        // Given the accounting setup page with a login popup open inside it
        const closeSetup = jest.fn();
        await renderAndSettle(
            <ConnectToMergeFlow
                setupLink={MAIN_WEB_VIEW_URL}
                title="Connect"
                onDone={closeSetup}
            />,
        );
        fireEvent(screen.getByTestId('about:blank'), 'loadEnd');
        const mainPage = await screen.findByTestId(MAIN_WEB_VIEW_URL, undefined, {timeout: 5000});
        fireEvent(mainPage, 'openWindow', {nativeEvent: {targetUrl: POPUP_URL}});
        expect(screen.getByTestId(POPUP_URL)).toBeOnTheScreen();

        // When the back button is pressed twice before the screen updates in between
        act(() => {
            closeTop();
            closeTop();
        });

        // Then the setup page is still open, because both presses found the popup open, and nothing below it was closed
        expect(closeSetup).not.toHaveBeenCalled();
        expect(closeModalBelow).not.toHaveBeenCalled();
    });

    it('is still asked again when it is a popover', async () => {
        // Given a popover that refuses to close
        const requestClose = jest.fn((event?: CustomEvent) => event?.preventDefault());
        await renderAndSettle(
            <Popover
                isVisible
                anchorRef={{current: null}}
                onClose={requestClose}
            >
                <View />
            </Popover>,
        );

        // When Escape is pressed twice
        await pressEscape();
        await pressEscape();

        // Then both requests reach its owner, because the popover passes the refusal on
        expect(requestClose).toHaveBeenCalledTimes(2);
        expect(closeModalBelow).not.toHaveBeenCalled();
    });

    it('is still asked again when it is a popover without an overlay', async () => {
        // Given a popover without an overlay that refuses to close
        const requestClose = jest.fn((event?: CustomEvent) => event?.preventDefault());
        await renderAndSettle(
            <PopoverWithoutOverlay
                isVisible
                anchorRef={{current: null}}
                withoutOverlayRef={{current: null}}
                onClose={requestClose}
            >
                <View />
            </PopoverWithoutOverlay>,
        );

        // When it is asked to close twice
        await pressEscape();
        await pressEscape();

        // Then both requests reach its owner
        expect(requestClose).toHaveBeenCalledTimes(2);
        expect(closeModalBelow).not.toHaveBeenCalled();
    });
});
