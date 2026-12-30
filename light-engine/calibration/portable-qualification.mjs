import {portableEvidenceSha256} from './portable-evidence.mjs';
import {reviewMeasurementQualification} from './qualification-review.mjs';
import {reviewIosQualification} from './ios-qualification-review.mjs';

// A portable integrity envelope, not authentication or permission to activate calibration.
export function reviewPortableQualification(study){
 const sourceDigest=portableEvidenceSha256(study);
 const review=study?.schema==='thc-light-qualification-study@1'?reviewMeasurementQualification(study):
  study?.schema==='thc-light-ios-qualification-study@1'?reviewIosQualification(study):null;
 if(!review)throw new TypeError('Unsupported qualification study schema');
 return {schema:'thc-light-portable-qualification@1',digestAlgorithm:'RFC8785-SHA256',
  studySha256:sourceDigest,review,reviewSha256:portableEvidenceSha256(review),
  authenticityVerified:false,physicalAccuracyVerified:false,runtimeActivationPermitted:false,publicReleaseApproved:false};
}
