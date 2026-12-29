@RecipeImage
Feature: Uploading recipe images

  Scenario: An uploaded image is checked and published
    Given I have a PNG file
    When I ask to upload it as "image/png"
    Then "RESPONSE_STATUS" should be "201"
    And I store the value of "id" from the HTTP response as "UPLOAD_ID"
    And I store the value of "uploadUrl" from the HTTP response as "UPLOAD_URL"
    When I send the file to the upload URL as "image/png"
    Then "RESPONSE_STATUS" should be "200"
    When I send an HTTP POST request to "/recipe/image/{UPLOAD_ID}/complete"
    Then "RESPONSE_STATUS" should be "200"
    And I store the value of "imageUrl" from the HTTP response as "IMAGE_URL"
    And the image at "IMAGE_URL" should be the uploaded file, served as "image/png"
    # The pending copy is gone once the image is published.
    When I send an HTTP POST request to "/recipe/image/{UPLOAD_ID}/complete"
    Then "RESPONSE_STATUS" should be "404"

  Scenario: A file that only claims to be an image is rejected
    Given I have a file that says "<script>alert(1)</script>"
    When I ask to upload it as "image/png"
    And I store the value of "id" from the HTTP response as "UPLOAD_ID"
    And I store the value of "uploadUrl" from the HTTP response as "UPLOAD_URL"
    And I send the file to the upload URL as "image/png"
    Then "RESPONSE_STATUS" should be "200"
    When I send an HTTP POST request to "/recipe/image/{UPLOAD_ID}/complete"
    Then "RESPONSE_STATUS" should be "422"

  Scenario: The upload URL only accepts the size and type it was issued for
    Given I have a PNG file
    When I ask to upload it as "image/png"
    And I store the value of "uploadUrl" from the HTTP response as "UPLOAD_URL"
    And I send a bigger file to the upload URL as "image/png"
    Then "RESPONSE_STATUS" should be "403"
    When I send the file to the upload URL as "text/html"
    Then "RESPONSE_STATUS" should be "403"

  Scenario Outline: An upload that is not allowed gets no URL
    When I ask to upload "<type>" of <size> bytes
    Then "RESPONSE_STATUS" should be "<status>"

    Examples:
      | type          | size     | status |
      | image/svg+xml | 100      | 415    |
      | image/jpeg    | 10485761 | 413    |
      | image/jpeg    | 0        | 400    |
