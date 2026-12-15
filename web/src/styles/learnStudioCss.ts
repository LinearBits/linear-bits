/**
 * Sole static importer of hub chrome CSS for the Workspace graph.
 * Keep LearnDashboard / hub page modules off this file — sharing the static
 * import with an async child lets Vite attribute the CSS to that child and
 * cold `/learn/studio` boots without gallery layout styles.
 */
import './learn-studio.css';
