import Button from '@components/Button';
import Modal from '@components/Modal';
import {ModalActions} from '@components/Modal/Global/ModalContext';
import Text from '@components/Text';

import useConfirmModal from '@hooks/useConfirmModal';
import useThemeStyles from '@hooks/useThemeStyles';

import CONST from '@src/CONST';

import type {Meta} from 'storybook-react-rsbuild';

import React, {useState} from 'react';
import {View} from 'react-native';

/**
 * We use the Component Story Format for writing stories. Follow the docs here:
 *
 * https://storybook.js.org/docs/react/writing-stories/introduction#component-story-format
 */
const story: Meta<typeof Modal> = {
    title: 'Components/Stacked modals',
    component: Modal,
};

// Enough rows to make the second modal taller than the confirm dialog, so all three layers can be seen at once.
const EXPENSES = ['Breakfast', 'Taxi to the airport', 'Flight', 'Hotel', 'Lunch with the whole team in the city center', 'Train', 'Dinner', 'Parking'];

function Default() {
    const styles = useThemeStyles();
    const {showConfirmModal} = useConfirmModal();
    const [isFirstModalVisible, setIsFirstModalVisible] = useState(false);
    const [isSecondModalVisible, setIsSecondModalVisible] = useState(false);

    const confirmDelete = async () => {
        const {action} = await showConfirmModal({
            title: 'Delete expense',
            prompt: 'Are you sure you want to delete this expense?',
            confirmText: 'Delete',
            cancelText: 'Cancel',
            buttonVariant: CONST.BUTTON_VARIANT.DANGER,
            // Storybook has no navigation to go back in.
            shouldHandleNavigationBack: false,
        });
        if (action !== ModalActions.CONFIRM) {
            return;
        }
        setIsSecondModalVisible(false);
    };

    return (
        <>
            <Button
                onPress={() => setIsFirstModalVisible(true)}
                sentryLabel={CONST.SENTRY_LABEL.TEST.LABEL}
            >
                <Button.Text>Open the first modal</Button.Text>
            </Button>
            <Modal
                isVisible={isFirstModalVisible}
                onClose={() => setIsFirstModalVisible(false)}
                type={CONST.MODAL.MODAL_TYPE.RIGHT_DOCKED}
                accessibilityLabel="First modal"
            >
                <View style={[styles.p5, styles.gap3]}>
                    <Text>First modal</Text>
                    <Button
                        onPress={() => setIsSecondModalVisible(true)}
                        sentryLabel={CONST.SENTRY_LABEL.TEST.LABEL}
                    >
                        <Button.Text>Open the second modal</Button.Text>
                    </Button>
                    <Button
                        onPress={() => setIsFirstModalVisible(false)}
                        sentryLabel={CONST.SENTRY_LABEL.TEST.LABEL}
                    >
                        <Button.Text>Close</Button.Text>
                    </Button>
                </View>
                <Modal
                    isVisible={isSecondModalVisible}
                    onClose={() => setIsSecondModalVisible(false)}
                    type={CONST.MODAL.MODAL_TYPE.CENTERED_SMALL}
                    accessibilityLabel="Second modal"
                >
                    <View style={[styles.p5, styles.gap3]}>
                        <Text>Second modal</Text>
                        {EXPENSES.map((expense) => (
                            <Text key={expense}>{expense}</Text>
                        ))}
                        <Button
                            variant={CONST.BUTTON_VARIANT.DANGER}
                            onPress={confirmDelete}
                            sentryLabel={CONST.SENTRY_LABEL.TEST.LABEL}
                        >
                            <Button.Text>Delete expense</Button.Text>
                        </Button>
                    </View>
                </Modal>
            </Modal>
        </>
    );
}

export default story;
export {Default};
