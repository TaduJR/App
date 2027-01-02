import {fireEvent, screen, waitFor} from '@testing-library/react-native';

import ComposeProviders from '@components/ComposeProviders';
import {LocaleContextProvider} from '@components/LocaleContextProvider';
import {ModalActions, ModalProvider} from '@components/Modal/Global/ModalContext';
import OnyxListItemProvider from '@components/OnyxListItemProvider';
import Text from '@components/Text';
import {KeyboardStateProvider} from '@components/withKeyboardState';

import useConfirmModal from '@hooks/useConfirmModal';

import {setHasRadio} from '@libs/NetworkState';

import ReportActionCompose from '@pages/inbox/report/ReportActionCompose/ReportActionCompose';

import CONST from '@src/CONST';
import IntlStore from '@src/languages/IntlStore';
import ONYXKEYS from '@src/ONYXKEYS';

import type * as NativeNavigation from '@react-navigation/native';

import React from 'react';
import Onyx from 'react-native-onyx';
import {measureRenders} from 'reassure';

import type * as MockReanimatedModalModule from '../utils/mockReanimatedModal';

import waitForBatchedUpdates from '../utils/waitForBatchedUpdates';

// The mock ends the modal's animations, which never end by themselves in tests.
jest.mock('@components/Modal/ReanimatedModal', () => {
    const {default: MockReanimatedModal} = jest.requireActual<typeof MockReanimatedModalModule>('../utils/mockReanimatedModal');
    return MockReanimatedModal;
});

jest.mock('@gorhom/portal');

jest.mock('../../src/libs/Navigation/Navigation', () => ({
    navigate: jest.fn(),
    getReportRHPActiveRoute: jest.fn(),
    isTopmostRouteModalScreen: jest.fn(() => false),
}));

jest.mock('@react-navigation/native', () => ({
    ...jest.requireActual<typeof NativeNavigation>('@react-navigation/native'),
    useNavigation: () => ({
        navigate: jest.fn(),
        addListener: () => jest.fn(),
    }),
    useIsFocused: () => true,
    useNavigationState: () => {},
    useFocusEffect: jest.fn(),
    useRoute: () => jest.fn(),
}));

const REPORT_ID = '1';
const OPEN_DIALOG = 'Open the dialog';
const DIALOG_TITLE = 'Delete expense';
const CONFIRM = 'Delete';

const onAnswer = jest.fn();

function OpenDialogButton() {
    const {showConfirmModal} = useConfirmModal();

    const askForConfirmation = async () => {
        const {action} = await showConfirmModal({title: DIALOG_TITLE, prompt: 'Are you sure?', confirmText: CONFIRM, cancelText: 'Cancel'});
        onAnswer(action);
    };

    return (
        <Text
            onPress={askForConfirmation}
            sentryLabel={CONST.SENTRY_LABEL.TEST.LABEL}
        >
            {OPEN_DIALOG}
        </Text>
    );
}

function AppWithDialog({children}: {children?: React.ReactNode}) {
    return (
        <ComposeProviders components={[OnyxListItemProvider, LocaleContextProvider, KeyboardStateProvider, ModalProvider]}>
            {children}
            <OpenDialogButton />
        </ComposeProviders>
    );
}

/** `waitFor` runs outside `act`, which would join updates that the app renders one by one into a single commit. */
const waitForSeparateUpdates = () => waitFor(waitForBatchedUpdates);

async function openAndConfirmDialog() {
    onAnswer.mockClear();
    await waitForSeparateUpdates();
    expect(screen.queryByText(DIALOG_TITLE)).not.toBeOnTheScreen();

    fireEvent.press(screen.getByText(OPEN_DIALOG));
    await waitForSeparateUpdates();
    expect(screen.getByText(DIALOG_TITLE)).toBeOnTheScreen();

    fireEvent.press(screen.getByText(CONFIRM));
    await waitForSeparateUpdates();
    expect(screen.queryByText(DIALOG_TITLE)).not.toBeOnTheScreen();
    expect(onAnswer.mock.calls).toEqual([[ModalActions.CONFIRM]]);
}

describe('Confirm dialog', () => {
    beforeAll(async () => {
        Onyx.init({
            keys: ONYXKEYS,
            evictableKeys: [ONYXKEYS.COLLECTION.REPORT_ACTIONS],
        });
        await IntlStore.load(CONST.LOCALES.EN);
    });

    beforeEach(async () => {
        setHasRadio(true);
        await Onyx.merge(`${ONYXKEYS.COLLECTION.REPORT}${REPORT_ID}`, {
            reportID: REPORT_ID,
            reportName: 'Test Report',
            type: CONST.REPORT.TYPE.CHAT,
        });
        await waitForBatchedUpdates();
    });

    afterEach(async () => {
        await Onyx.clear();
        await waitForBatchedUpdates();
    });

    test('[ConfirmModal] should open and close', async () => {
        // Given a screen where only the dialog reacts to open modals, so the count is what the dialog itself costs
        const ui = <AppWithDialog />;

        // When the dialog is opened and confirmed until it is gone, because a dialog that stays open would leave the closing out of the count
        const scenario = openAndConfirmDialog;

        // Then reassure counts the commits of the opening and the closing
        await measureRenders(ui, {scenario});
    });

    test('[ConfirmModal] should open and close over the chat composer', async () => {
        // Given the chat composer, which reads the state of open modals and renders again each time a dialog changes it
        const ui = (
            <AppWithDialog>
                <ReportActionCompose reportID={REPORT_ID} />
            </AppWithDialog>
        );

        // When the dialog is opened and confirmed with the composer really on screen, or this would only repeat the count without it
        const scenario = async () => {
            await screen.findByTestId('composer');
            await openAndConfirmDialog();
        };

        // Then reassure counts the same commits plus the ones the composer adds
        await measureRenders(ui, {scenario});
    });
});
