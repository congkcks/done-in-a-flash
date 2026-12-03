import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { createApiNotebookRepository } from "@/features/api/notebook.api";
import { createApiPersonalizationRepository } from "@/features/api/personalization.api";
import { createApiProgressRepository } from "@/features/api/progress.api";
import { createApiQuizRepository } from "@/features/api/quiz.api";
import { createApiStudyRepository } from "@/features/api/study.api";
import {
  getCloudSnapshot,
  hydrateCloudUser,
  resetCloudSnapshot,
  subscribeCloudSnapshot,
} from "@/features/api/sync.service";
import { useAuth } from "@/features/auth/auth-context";
import { mockNotebookRepository } from "@/features/mock/notebook.mock";
import { mockProgressRepository } from "@/features/mock/progress.mock";
import { mockQuizRepository } from "@/features/mock/quiz.mock";
import { mockStudyRepository } from "@/features/mock/study.mock";
import {
  createVocabularyRepository,
  mockVocabularyRepository,
} from "@/features/mock/vocabulary.mock";
import type { NotebookRepository } from "@/features/notebook/notebook.repository";
import type { PersonalizationRepository } from "@/features/personalization/personalization.repository";
import { mockPersonalizationRepository } from "@/features/personalization/personalization.service";
import type { ProgressOverview, ProgressRepository } from "@/features/progress/progress.repository";
import type { QuizRepository } from "@/features/quiz/quiz.repository";
import { subscribeDemoAuth } from "@/features/shared/demo-auth";
import type { StudyRepository } from "@/features/study/study.repository";
import {
  getVocabularyStoreSnapshot,
  loadVocabularyDataset,
  subscribeVocabularyStore,
  type VocabularyDatasetStatus,
} from "@/features/vocabulary/vocabulary.loader";
import type { VocabularyRepository } from "@/features/vocabulary/vocabulary.repository";

export interface AppRepositories {
  vocabulary: VocabularyRepository;
  notebook: NotebookRepository;
  study: StudyRepository;
  quiz: QuizRepository;
  progress: ProgressRepository;
  personalization: PersonalizationRepository;
}

const defaultMockRepositories: AppRepositories = {
  vocabulary: mockVocabularyRepository,
  notebook: mockNotebookRepository,
  study: mockStudyRepository,
  quiz: mockQuizRepository,
  progress: mockProgressRepository,
  personalization: mockPersonalizationRepository,
};

function createApiRepositories(): AppRepositories {
  const notebook = createApiNotebookRepository();
  const study = createApiStudyRepository();
  const quiz = createApiQuizRepository();
  const progress = createApiProgressRepository();
  const personalization = createApiPersonalizationRepository(quiz);
  const vocabulary = createVocabularyRepository({
    getState: () => {
      const snap = getCloudSnapshot();
      return {
        userId: snap.userId,
        learningRecords: snap.learningRecords,
        notebookRecords: snap.notebookRecords,
      };
    },
    toggleSaved: (wordId) => notebook.toggleSaved(wordId),
  });

  return {
    vocabulary,
    notebook,
    study,
    quiz,
    progress,
    personalization,
  };
}

const RepositoryContext = createContext<AppRepositories>(defaultMockRepositories);

export function RepositoryProvider({
  children,
  repositories,
}: {
  children: ReactNode;
  repositories?: AppRepositories;
}) {
  const { mode, user, status } = useAuth();

  const resolvedRepositories = useMemo(() => {
    if (repositories) return repositories;
    if (mode === "api") {
      return createApiRepositories();
    }
    return defaultMockRepositories;
  }, [repositories, mode]);

  useEffect(() => {
    if (mode !== "api") return;
    if (getVocabularyStoreSnapshot().status === "idle") {
      void loadVocabularyDataset();
    }
    if (status === "authenticated" && user) {
      void hydrateCloudUser(user.id, user.email);
    } else if (status === "unauthenticated") {
      resetCloudSnapshot();
    }
  }, [mode, status, user]);

  return (
    <RepositoryContext.Provider value={resolvedRepositories}>
      {children}
    </RepositoryContext.Provider>
  );
}

export function useRepositories(): AppRepositories {
  return useContext(RepositoryContext);
}

export function useVocabularyDataset(autoLoad = true): {
  status: VocabularyDatasetStatus;
  error: string | null;
  retry: () => void;
} {
  const [snapshot, setSnapshot] = useState(() => getVocabularyStoreSnapshot());

  useEffect(() => {
    setSnapshot(getVocabularyStoreSnapshot());
    const unsub = subscribeVocabularyStore(() => {
      setSnapshot(getVocabularyStoreSnapshot());
    });
    if (autoLoad && getVocabularyStoreSnapshot().status === "idle") {
      void loadVocabularyDataset();
    }
    return unsub;
  }, [autoLoad]);

  return {
    status: snapshot.status,
    error: snapshot.error,
    retry: () => {
      void loadVocabularyDataset({ forceReload: true });
    },
  };
}

export function useProgressOverview(options: { loadDataset?: boolean } = {}): {
  overview: ProgressOverview;
  hydrated: boolean;
  datasetStatus: VocabularyDatasetStatus;
  datasetError: string | null;
  retryDataset: () => void;
  storageNotice: string | null;
  version: number;
} {
  const { progress } = useRepositories();
  const [hydrated, setHydrated] = useState(false);
  const [version, setVersion] = useState(0);
  const dataset = useVocabularyDataset(options.loadDataset ?? true);

  useEffect(() => {
    progress.hydrate();
    setHydrated(true);
    setVersion((v) => v + 1);
    const unsubProgress = progress.subscribe(() => {
      setVersion((v) => v + 1);
    });
    const unsubCloud = subscribeCloudSnapshot(() => {
      setVersion((v) => v + 1);
    });
    const unsubAuth = subscribeDemoAuth(() => {
      setVersion((v) => v + 1);
    });
    return () => {
      unsubProgress();
      unsubCloud();
      unsubAuth();
    };
  }, [progress]);

  const overview = progress.getOverview();
  const storageNotice = hydrated ? progress.getStorageNotice() : null;

  return {
    overview,
    hydrated,
    datasetStatus: dataset.status,
    datasetError: dataset.error,
    retryDataset: dataset.retry,
    storageNotice,
    version,
  };
}
