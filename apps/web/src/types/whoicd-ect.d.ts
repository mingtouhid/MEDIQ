declare module "@whoicd/icd11ect" {
  export interface SelectedEntity {
    iNo?: string;
    uri?: string;
    linearizationUri?: string;
    foundationUri?: string;
    code?: string;
    title?: string;
    bestMatchText?: string;
    selectedText?: string;
  }

  export interface EctSettings {
    apiServerUrl: string;
    apiSecured?: boolean;
    icdMinorVersion?: string;
    icdLinearization?: string;
    language?: string;
    popupMode?: boolean;
    wordsAvailable?: boolean;
    chaptersFilter?: string;
  }

  export interface EctCallbacks {
    selectedEntityFunction?: (entity: SelectedEntity) => void;
    searchStartedFunction?: () => void;
    searchEndedFunction?: () => void;
  }

  export const Handler: {
    configure: (settings: EctSettings, callbacks?: EctCallbacks) => void;
    clear?: (iNo: number | string) => void;
  };
}

declare module "@whoicd/icd11ect/style.css";
