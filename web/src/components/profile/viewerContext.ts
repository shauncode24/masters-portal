import { createContext, useContext } from 'react'

export interface Shown {
  documentId: string
  page: number
}

/** Opens a document beside the form. */
export const ViewerContext = createContext<(shown: Shown) => void>(() => {})

export const useViewer = () => useContext(ViewerContext)
