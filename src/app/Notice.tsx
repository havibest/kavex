import { createContext, useContext } from 'react';

export type NoticeFn = (message: string) => void;
export const NoticeContext = createContext<NoticeFn>(() => undefined);
export const useNotice = () => useContext(NoticeContext);
