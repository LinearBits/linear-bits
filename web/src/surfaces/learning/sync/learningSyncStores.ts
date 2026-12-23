// Eager side-effect imports — each module registers its createServerSync engine
// at load time. Without these, hydrate can run before Workspace lazy-loads the
// stores and permanently skip with an empty allSyncs() set.
import '@/store/persistence/srs';
import '@/store/persistence/reading';
import '@/store/persistence/assessments';
import '@/store/persistence/activity';
import '@/store/persistence/problemMemoryCards';
import '@/store/persistence/memoryRoomChoices';
import '@/store/persistence/scenePreferences';
import '@/store/persistence/notes';
import '@/store/persistence/bookmarks';
import '@/store/persistence/problemTags';
import '@/store/persistence/enrollments';
import '@/store/persistence/typeAlongProgress';
import '@/store/persistence/typeAlongPrefs';
import '@/store/persistence/codeDrafts';
import '@/store/persistence/learnProfile';
import '@/store/persistence/dailyChallenge';
import '@/store/persistence/xp';
// Scratch pads, run history and type-along records: born in the browser,
// saved to the account for Pro.
import '@/store/persistence/syncedRecords';
// Memory-room study state (room notes, recall log, drill scores) keeps its
// browser copy beside the study UI; its engine registers here like the rest.
import '@/surfaces/learning/learn/memory-room/study/studySync';
