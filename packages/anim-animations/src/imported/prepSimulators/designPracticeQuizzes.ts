import findMedianFromDataStreamQuiz from '@linearbits/course-design/problem-quizzes/find-median-from-data-stream' with { type: 'json' };
import findServersThatHandledMostNumberOfRequestsQuiz from '@linearbits/course-design/problem-quizzes/find-servers-that-handled-most-number-of-requests' with { type: 'json' };
import guessTheWordQuiz from '@linearbits/course-design/problem-quizzes/guess-the-word' with { type: 'json' };
import insertDeleteGetrandomO1Quiz from '@linearbits/course-design/problem-quizzes/insert-delete-getrandom-o1' with { type: 'json' };
import loadBalancerQuiz from '@linearbits/course-design/problem-quizzes/load-balancer' with { type: 'json' };
import logAnalyzerQuiz from '@linearbits/course-design/problem-quizzes/log-analyzer' with { type: 'json' };
import loggerRateLimiterQuiz from '@linearbits/course-design/problem-quizzes/logger-rate-limiter' with { type: 'json' };
import meetingRoomsIiiQuiz from '@linearbits/course-design/problem-quizzes/meeting-rooms-iii' with { type: 'json' };
import myCalendarIQuiz from '@linearbits/course-design/problem-quizzes/my-calendar-i' with { type: 'json' };
import phoneDirectoryQuiz from '@linearbits/course-design/problem-quizzes/phone-directory' with { type: 'json' };
import randomPickIndexQuiz from '@linearbits/course-design/problem-quizzes/random-pick-index' with { type: 'json' };
import randomPickWithWeightQuiz from '@linearbits/course-design/problem-quizzes/random-pick-with-weight' with { type: 'json' };
import rangeModuleQuiz from '@linearbits/course-design/problem-quizzes/range-module' with { type: 'json' };
import readNCharactersGivenRead4IiCallMultipleTimesQuiz from '@linearbits/course-design/problem-quizzes/read-n-characters-given-read4-ii-call-multiple-times' with { type: 'json' };
import rleIteratorQuiz from '@linearbits/course-design/problem-quizzes/rle-iterator' with { type: 'json' };
import sequentiallyOrdinalRankTrackerQuiz from '@linearbits/course-design/problem-quizzes/sequentially-ordinal-rank-tracker' with { type: 'json' };
import snapshotArrayQuiz from '@linearbits/course-design/problem-quizzes/snapshot-array' with { type: 'json' };
import stockPriceFluctuationQuiz from '@linearbits/course-design/problem-quizzes/stock-price-fluctuation' with { type: 'json' };
import tinyUrlQuiz from '@linearbits/course-design/problem-quizzes/tiny-url' with { type: 'json' };
import versionControlSnapshotQuiz from '@linearbits/course-design/problem-quizzes/version-control-snapshot' with { type: 'json' };
import type { QuizQuestion } from '@linear-anim/runtime';

const quizBanks = {
  'find-median-from-data-stream': findMedianFromDataStreamQuiz,
  'find-servers-that-handled-most-number-of-requests':
    findServersThatHandledMostNumberOfRequestsQuiz,
  'guess-the-word': guessTheWordQuiz,
  'insert-delete-getrandom-o1': insertDeleteGetrandomO1Quiz,
  'load-balancer': loadBalancerQuiz,
  'log-analyzer': logAnalyzerQuiz,
  'logger-rate-limiter': loggerRateLimiterQuiz,
  'meeting-rooms-iii': meetingRoomsIiiQuiz,
  'my-calendar-i': myCalendarIQuiz,
  'phone-directory': phoneDirectoryQuiz,
  'random-pick-index': randomPickIndexQuiz,
  'random-pick-with-weight': randomPickWithWeightQuiz,
  'range-module': rangeModuleQuiz,
  'read-n-characters-given-read4-ii-call-multiple-times':
    readNCharactersGivenRead4IiCallMultipleTimesQuiz,
  'rle-iterator': rleIteratorQuiz,
  'sequentially-ordinal-rank-tracker': sequentiallyOrdinalRankTrackerQuiz,
  'snapshot-array': snapshotArrayQuiz,
  'stock-price-fluctuation': stockPriceFluctuationQuiz,
  'tiny-url': tinyUrlQuiz,
  'version-control-snapshot': versionControlSnapshotQuiz,
};

export function designPracticeQuiz(slug: keyof typeof quizBanks): QuizQuestion[] {
  const bank = quizBanks[slug] as QuizQuestion[];
  return bank.map((question) => ({
    ...question,
    choices: question.choices.map((choice) => ({ ...choice })),
  }));
}
