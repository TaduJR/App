/**
 * Runs the real ReanimatedModal in Jest, where Reanimated and the native modal window are mocked and so never report that they are done.
 * Every opening and closing ends by itself right after it starts. Call `holdModalMotion` to look at a modal that is still opening or closing.
 */
import {act} from '@testing-library/react-native';

import type * as ReanimatedModalModule from '@components/Modal/ReanimatedModal';
import type ReanimatedModalProps from '@components/Modal/ReanimatedModal/types';
import type {ContainerProps} from '@components/Modal/ReanimatedModal/types';

import getPlatform from '@libs/getPlatform';

import CONST from '@src/CONST';

import type {ComponentType, ReactNode, RefObject} from 'react';
import type {ModalProps} from 'react-native';

import React, {createContext, useContext, useEffect, useRef, useState} from 'react';
import {View} from 'react-native';

jest.mock('@components/Modal/ReanimatedModal/Container', () => MockContainer);
jest.mock('react-native/Libraries/Modal/Modal', () => ({__esModule: true, default: MockModal}));

const {default: JestModal} = jest.requireActual<{default: ComponentType<ModalProps>}>('@react-native/jest-preset/jest/mocks/Modal');

// Looked up when the modal renders, so it replaces the mock in jest/setup.ts, which ignores `skipExiting`.
Object.assign(jest.requireMock<Record<string, unknown>>('react-native-reanimated'), {LayoutAnimationConfig: MockLayoutAnimationConfig});

const IsModalMountedContext = createContext<RefObject<boolean> | null>(null);
const SkipExitingContext = createContext(false);

let heldMoves: Array<() => void> = [];
let isMotionHeld = false;

/** Ends every opening and closing that `holdModalMotion` keeps in progress. */
function finishModalMotion() {
    act(() => {
        const moves = heldMoves;
        heldMoves = [];
        for (const finishMove of moves) {
            finishMove();
        }
    });
}

/** Keeps every opening and closing that starts from now on in progress until the test calls `finishModalMotion`. */
function holdModalMotion() {
    isMotionHeld = true;
}

/** Ends what is in progress, and lets every later opening and closing end by itself again. */
function releaseModalMotion() {
    isMotionHeld = false;
    finishModalMotion();
}

function startMove(finishMove: () => void) {
    if (isMotionHeld) {
        heldMoves.push(finishMove);
        return;
    }
    // The end has to come after the commit that started the move, as it does in the app. Jest's fake timers would hold back a timer, but not a promise.
    Promise.resolve().then(() => act(finishMove));
}

function MockLayoutAnimationConfig({skipExiting = false, children}: {skipExiting?: boolean; children: ReactNode}) {
    return <SkipExitingContext.Provider value={skipExiting}>{children}</SkipExitingContext.Provider>;
}

function MockModal({visible = true, onDismiss, children, ...props}: ModalProps) {
    const isMountedRef = useRef(false);
    const wasVisibleRef = useRef(visible);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        // React Native never calls onDismiss on Android.
        if (wasVisibleRef.current && !visible && getPlatform() !== CONST.PLATFORM.ANDROID) {
            onDismiss?.();
        }
        wasVisibleRef.current = visible;
    }, [visible, onDismiss]);

    return (
        <IsModalMountedContext.Provider value={isMountedRef}>
            <JestModal
                visible={visible}
                {...props}
            >
                {children}
            </JestModal>
        </IsModalMountedContext.Provider>
    );
}

function MockContainer({ref, style, pointerEvents, children, onOpenCallBack, onCloseCallBack}: Pick<ReanimatedModalProps, 'style' | 'children'> & ContainerProps) {
    const isModalMountedRef = useContext(IsModalMountedContext);
    const shouldSkipExiting = useContext(SkipExitingContext);
    if (!isModalMountedRef) {
        throw new Error('The Modal of react-native was loaded before tests/utils/mockReanimatedModal, so its mock is not used and no modal would ever finish opening.');
    }

    // Reanimated keeps the callback of the first render for the opening, and the callback of the last render for the closing.
    const [finishOpening] = useState(() => onOpenCallBack);
    const finishClosingRef = useRef(onCloseCallBack);

    useEffect(() => {
        finishClosingRef.current = onCloseCallBack;
    }, [onCloseCallBack]);

    useEffect(() => {
        // With `skipExiting`, a modal that is removed as a whole has no closing animation, so nothing is reported for it.
        const startMoveUnlessSkipped = (finishMove: () => void) =>
            startMove(() => {
                if (shouldSkipExiting && !isModalMountedRef.current) {
                    return;
                }
                finishMove();
            });

        startMoveUnlessSkipped(finishOpening);
        return () => startMoveUnlessSkipped(() => finishClosingRef.current());
    }, [finishOpening, isModalMountedRef, shouldSkipExiting]);

    return (
        <View
            ref={ref}
            style={style}
            pointerEvents={pointerEvents}
        >
            {children}
        </View>
    );
}

const {default: ReanimatedModal} = jest.requireActual<typeof ReanimatedModalModule>('@components/Modal/ReanimatedModal');

/** @public Read only through `jest.requireActual` in tests, which knip cannot see. Remove this tag together with the last such call. */
export default ReanimatedModal;
export {finishModalMotion, holdModalMotion, releaseModalMotion};
