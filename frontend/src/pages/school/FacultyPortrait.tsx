import type { TeacherProfile } from './schoolData';
const positions: Record<string, string> = {
  'sarah-johnson': '0% 0%', 'emma-wilson': '50% 0%', 'rohan-verma': '100% 0%',
  'meera-deshmukh': '0% 100%', 'kavita-iyer': '50% 100%', 'vikram-rao': '100% 100%',
};

export function FacultyPortrait({ teacher }: { teacher: TeacherProfile }) {
  return <div className="faculty-portrait" role="img" aria-label={'Illustrated portrait of ' + teacher.name} style={{ backgroundPosition: positions[teacher.id] }} />;
}
