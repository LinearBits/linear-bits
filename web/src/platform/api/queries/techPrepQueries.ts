import { fetchTechPrepState, type TechPrepStatePayload } from '../techPrepApi';
import { accountQuery, platformData, type AccountQuery } from '../query/accountQuery';

export function techPrepStateQuery(): AccountQuery<TechPrepStatePayload> {
  return accountQuery(['learning', 'tech-prep', 'state'], async (signal) => {
    const data = await platformData(fetchTechPrepState(signal));
    if (!data) throw new Error('Empty tech prep state response');
    return data;
  });
}
