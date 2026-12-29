# recipe-planner

## Running tests

| Description       | Command                             |
|-------------------|-------------------------------------|
| Unit tests        | mvn clean test                      |
| Integration tests | mvn clean test -P integration-tests |

## Recipe image uploads

Recipe images are uploaded from the browser straight to S3. The API signs a URL for one file of a given type
and size, the browser sends the file to `pending/`, and the API then checks that it really is a JPEG, PNG or
WebP before moving it to `recipe-images/`, where it is public. The size limit is 10 MB.

Without a bucket the rest of the app works as usual and uploads are refused.

| Variable                                     | Description                                                       |
|----------------------------------------------|-------------------------------------------------------------------|
| `RECIPE_IMAGE_BUCKET`                        | Bucket name. Uploads are off when empty                           |
| `RECIPE_IMAGE_REGION`                        | Region of the bucket, `us-east-1` by default                      |
| `RECIPE_IMAGE_PUBLIC_BASE_URL`               | Optional. Where images are served from, if not the bucket itself  |
| `RECIPE_IMAGE_ENDPOINT`                      | Optional. Endpoint of an S3-compatible store other than AWS       |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Credentials, or any other source the AWS SDK looks in by default  |

### Bucket setup

Replace `BUCKET` and the origin with your own.

CORS, so the browser is allowed to upload:

```json
[
  {
    "AllowedOrigins": ["https://food.example.com"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"]
  }
]
```

Bucket policy, so images can be viewed. "Block public access" has to allow public bucket policies:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::BUCKET/recipe-images/*"
    }
  ]
}
```

IAM policy for the app's credentials. Without `s3:ListBucket`, S3 reports a missing file as forbidden:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": "arn:aws:s3:::BUCKET/pending/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::BUCKET/recipe-images/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::BUCKET"
    }
  ]
}
```

Lifecycle rule: expire objects under `pending/` after 1 day, to clear uploads that were never finished.
