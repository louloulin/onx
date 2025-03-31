import { MainChannels } from '@onlook/models/constants';
import { ipcMain } from 'electron';
import { getRefreshedAuthTokens, signIn, signOut } from '../auth';
import { PersistentStorage } from '../storage';

export function listenForAuthMessages() {
    ipcMain.handle(MainChannels.SIGN_IN, (e: Electron.IpcMainInvokeEvent, args) => {
        signIn(args.provider);
    });

    ipcMain.handle(MainChannels.SIGN_OUT, (e: Electron.IpcMainInvokeEvent) => {
        signOut();
    });

    ipcMain.handle(MainChannels.GET_USER_METADATA, (e: Electron.IpcMainInvokeEvent) => {
        return PersistentStorage.USER_METADATA.read();
    });

    ipcMain.handle(MainChannels.IS_USER_SIGNED_IN, async (e: Electron.IpcMainInvokeEvent) => {
        try {
            // If we can refresh tokens successfully, user is signed in
            await getRefreshedAuthTokens();
            return true;
        } catch (error) {
            console.log('User is not signed in or token refresh failed:', error);
            return false;
        }
    });

    ipcMain.handle(MainChannels.GET_AUTH_TOKENS, async (e: Electron.IpcMainInvokeEvent) => {
        try {
            return await getRefreshedAuthTokens();
        } catch (error) {
            console.error('Failed to get auth tokens:', error);
            return null;
        }
    });
}
